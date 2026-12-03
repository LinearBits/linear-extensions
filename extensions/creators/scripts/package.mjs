import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';
import { loadEnv } from 'vite';
import { renderCaptureOriginsScript, resolveConfiguredOrigins } from './customize-zip.mjs';

const extensionRoot = fileURLToPath(new URL('../', import.meta.url));
const dist = join(extensionRoot, 'dist');
const manifest = JSON.parse(await readFile(join(dist, 'manifest.json'), 'utf8'));
if (manifest.manifest_version !== 3 || !/^\d+\.\d+\.\d+$/.test(manifest.version))
  throw new Error('Extension manifest has no valid release version.');

const env = {
  ...loadEnv('production', extensionRoot, ['VITE_PUBLIC_APP_URL', 'CAPTURE_TRUSTED_ORIGINS']),
  ...process.env,
};
const publicOrigin = env.VITE_PUBLIC_APP_URL?.trim();
const referenceOrigin = new URL(manifest.homepage_url).origin;
const trustedOrigins = resolveConfiguredOrigins(
  env.CAPTURE_TRUSTED_ORIGINS,
  publicOrigin,
  referenceOrigin,
);
if (trustedOrigins !== null) {
  await writeFile(join(dist, 'capture-origins.js'), renderCaptureOriginsScript(trustedOrigins));
}
if (publicOrigin) {
  manifest.homepage_url = new URL('/capture-extension.html', publicOrigin).href;
}
// dist/ is the developer build: it also reaches local servers and learn-dev, and its build
// stamp lets an unpacked install tell a rebuild at the same version apart (options.html
// compares the running stamp with the one on disk and offers a reload).
manifest.version_name = `${manifest.version} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
await writeFile(join(dist, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// The store and site download support regular web pages and use a plain version.
const PRODUCTION_HOSTS = ['https://*/*', 'http://*/*'];
const storeManifest = structuredClone(manifest);
delete storeManifest.version_name;
storeManifest.host_permissions = PRODUCTION_HOSTS;
for (const script of storeManifest.content_scripts) script.matches = PRODUCTION_HOSTS;

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const absolute = join(directory, entry.name);
      return entry.isDirectory() ? filesUnder(absolute) : [absolute];
    }),
  );
  return files.flat().sort();
}

const zip = new AdmZip();
for (const absolute of await filesUnder(dist)) {
  const name = relative(dist, absolute).replaceAll('\\', '/');
  // extension-creators.css / creators.css / web.css is a side effect of bundling the engine; tools.js inlines its own CSS.
  if (
    name.startsWith('.') ||
    name.endsWith('.map') ||
    name.endsWith('.zip') ||
    name === 'extension-creators.css' ||
    name === 'creators.css' ||
    name === 'tools.css' ||
    name === 'web.css' ||
    name === 'linear-learn.css'
  ) {
    continue;
  }
  zip.addFile(
    name,
    name === 'manifest.json'
      ? Buffer.from(`${JSON.stringify(storeManifest, null, 2)}\n`)
      : await readFile(absolute),
  );
}
// Normalize entry timestamps so repeated builds produce byte-identical ZIPs.
const REPRODUCIBLE_ZIP_TIME = new Date('2026-01-01T00:00:00Z');
for (const entry of zip.getEntries()) {
  entry.header.time = REPRODUCIBLE_ZIP_TIME;
}
const bytes = zip.toBuffer();
const releaseDirectory = resolve(
  extensionRoot,
  process.env.CREATORS_RELEASE_DIR?.trim() || 'release',
);
await mkdir(releaseDirectory, { recursive: true });
const release = join(releaseDirectory, `linearbits-capture-tools-${manifest.version}.zip`);
const packagedZip = join(dist, 'linearbits-capture-extension.zip');
await Promise.all([writeFile(release, bytes), writeFile(packagedZip, bytes)]);
process.stdout.write(
  `Packaged ${manifest.version} for the store (${PRODUCTION_HOSTS.join(', ')}): ${release}\n`,
);
