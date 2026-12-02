import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

test('chrome manifest is MV3, scopes install-time host access to LinearBits, and keeps job-site access optional', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, packageJson.version);
  assert.ok(manifest.description.length <= 132, 'Chrome Web Store limits the manifest description to 132 characters');
  assert.ok(manifest.permissions.includes('activeTab'));
  assert.ok(manifest.permissions.includes('scripting'));
  assert.ok(manifest.permissions.includes('sidePanel'));
  assert.ok(manifest.permissions.includes('contextMenus'));
  assert.ok(manifest.permissions.includes('notifications'));
  assert.ok(manifest.permissions.includes('tabs'));
  assert.ok(manifest.permissions.includes('favicon'));
  assert.equal(manifest.omnibox?.keyword, 'lj');
  assert.equal(manifest.side_panel?.default_path, 'popup.html');
  assert.deepEqual(manifest.host_permissions, [
    'https://linearbits.com/*',
    'https://www.linearbits.com/*',
    'https://learn-dev.linearbits.com/*',
    'http://localhost/*',
    'http://127.0.0.1/*',
  ]);
  assert.ok(!manifest.host_permissions.includes('https://*/*'));
  assert.ok(!manifest.host_permissions.includes('http://*/*'));
  assert.deepEqual(manifest.optional_host_permissions, ['https://*/*', 'http://*/*']);
  assert.equal(manifest.content_scripts?.length, 1);
  assert.deepEqual(manifest.content_scripts[0].js, ['linearbits-bridge.js']);
  assert.deepEqual(manifest.content_scripts[0].matches, manifest.host_permissions);
});

test('background targets the versioned bearer-token extension API contract', async () => {
  const source = await readFile(path.join(root, 'background.js'), 'utf8');
  assert.match(source, /const API_PREFIX = '\/api\/extension\/v1'/);
  assert.match(source, /apiRequest\('\/applications\/status'/);
  assert.match(source, /method: 'POST'/);
  assert.match(source, /externalJobId/);
  assert.match(source, /apiRequest\('\/applications\/by-url'/);
  assert.match(source, /Authorization = `Bearer/);
  assert.match(source, /method: 'PUT'/);
  assert.match(source, /clientEventId/);
  assert.match(source, /allFrames: true/);
  assert.match(source, /message\.likelyApplication/);
  assert.match(source, /HTTPS is required outside local development/);
  assert.match(source, /testConnectionSettings/);
  assert.match(source, /apiRequestWithSettings/);
  assert.doesNotMatch(source, /credentials: 'include'/);
});

test('submit watcher gates detection on an application-form signature', async () => {
  const source = await readFile(path.join(root, 'watcher.js'), 'utf8');
  assert.match(source, /likelyApplicationForm/);
  assert.match(source, /input\[type="file"\]/);
  assert.match(source, /likelyApplication: true/);
  assert.match(source, /safeFormAction/);
  assert.match(source, /application-control-click/);
  assert.match(source, /lastSubmissionSignature/);
  assert.match(source, /url\.username = ''/);
});

test('build emits the complete reviewed browser icon set', async () => {
  const source = await readFile(path.join(root, 'scripts/build.mjs'), 'utf8');
  for (const size of [16, 32, 48, 96, 128]) assert.match(source, new RegExp(`icon${size}\\.png`));
});

test('store media contract uses exact unique PNG dimensions', async () => {
  const spec = JSON.parse(await readFile(path.join(root, 'store/media/spec.json'), 'utf8'));
  assert.equal(spec.assets.length, 7);
  assert.equal(new Set(spec.assets.map((asset) => asset.file)).size, spec.assets.length);
  assert.ok(spec.assets.every((asset) => asset.file.endsWith('.png') && asset.width > 0 && asset.height > 0));
});
