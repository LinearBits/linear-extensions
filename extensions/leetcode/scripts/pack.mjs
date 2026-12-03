import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const srcDir = join(root, 'src');
const archive = resolve(root, process.env.LEETCODE_PACKAGE_OUT || 'extension-leetcode.zip');
const configured = process.env.LEETCODE_LEARN_ORIGIN?.trim();
const origin = configured ? URL.parse(configured) : null;
if (
  configured &&
  (!origin ||
    origin.username ||
    origin.password ||
    origin.href !== `${origin.origin}/` ||
    !(
      origin.protocol === 'https:' ||
      (origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))
    ))
) {
  throw new Error('LEETCODE_LEARN_ORIGIN must be an HTTPS or loopback HTTP origin.');
}

const stage = mkdtempSync(join(tmpdir(), 'linear-leetcode-extension-'));
try {
  const files = ['manifest.json', 'content.css', 'roomCatalog.js', 'roomOverlay.js', 'content.js'];
  for (const name of files) {
    copyFileSync(join(srcDir, name), join(stage, name));
  }
  if (origin) {
    const catalogPath = join(stage, 'roomCatalog.js');
    const catalog = readFileSync(catalogPath, 'utf8');
    const marker = /const LEARN_ORIGIN = '[^']+';/;
    if (!marker.test(catalog)) throw new Error('Missing Learn origin in the room catalog.');
    writeFileSync(catalogPath, catalog.replace(
      marker,
      () => `const LEARN_ORIGIN = ${JSON.stringify(origin.origin)};`,
    ));
  }
  const stagedArchive = join(stage, 'extension.zip');
  execFileSync('zip', ['-q', stagedArchive, ...files], { cwd: stage });
  copyFileSync(stagedArchive, archive);
  console.log(archive);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
