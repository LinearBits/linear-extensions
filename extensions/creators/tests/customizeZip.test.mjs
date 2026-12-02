import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import AdmZip from 'adm-zip';
import { customizeCreatorsZip, DEFAULT_PACKAGED_ZIP } from '../scripts/customize-zip.mjs';

test('customizeCreatorsZip patches trusted origins and homepage URL inside the prebuilt zip', async (t) => {
  if (!existsSync(DEFAULT_PACKAGED_ZIP)) {
    t.skip('Run npm run build first to produce dist/linearbits-capture-extension.zip');
    return;
  }
  const dir = await mkdtemp(join(tmpdir(), 'creators-customize-zip-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const outputPath = join(dir, 'custom.zip');

  const result = await customizeCreatorsZip({
    outputPath,
    trustedOrigins: 'https://studio.example.test, http://127.0.0.1:4410',
    publicAppUrl: 'https://learn.example.test',
  });

  assert.deepEqual(result.trustedOrigins, [
    'https://studio.example.test',
    'http://127.0.0.1:4410',
  ]);
  assert.equal(result.homepageUrl, 'https://learn.example.test/capture-extension.html');

  const zip = new AdmZip(await readFile(outputPath));
  const manifest = JSON.parse(zip.readAsText('manifest.json'));
  assert.equal(manifest.homepage_url, 'https://learn.example.test/capture-extension.html');
  assert.match(
    zip.readAsText('capture-origins.js'),
    /Object\.freeze\(\["https:\/\/studio\.example\.test","http:\/\/127\.0\.0\.1:4410"\]\)/,
  );
  assert.equal(zip.getEntry('extension-creators.css'), null);
});
