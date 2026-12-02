import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

function browserHarness() {
  const listeners = [];
  const event = (name) => ({ addListener(listener) { listeners.push([name, listener]); } });
  const chrome = {
    runtime: {
      id: 'linear-job-extension',
      getURL: (path = '') => `chrome-extension://linear-job-extension/${path}`,
      getManifest: () => ({ version: '0.3.0' }),
      onMessage: event('message'),
      onInstalled: event('installed'),
      onStartup: event('startup'),
    },
    alarms: { create() {}, onAlarm: event('alarm') },
    tabs: { onRemoved: event('tab-removed') },
  };
  return { chrome, listeners };
}

test('background module registers its MV3 lifecycle listeners', async () => {
  const { chrome, listeners } = browserHarness();
  globalThis.chrome = chrome;
  await import(`../background.js?test=${Date.now()}`);
  assert.deepEqual(
    listeners.map(([name]) => name),
    ['message', 'installed', 'startup', 'alarm', 'tab-removed'],
  );
  delete globalThis.chrome;
});

test('built classic worker loads all ordered dependencies and registers lifecycle listeners', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'job-companion-worker-'));
  try {
    const output = join(directory, 'dist');
    execFileSync(process.execPath, ['scripts/build.mjs', '--out-dir', output], {
      cwd: new URL('../', import.meta.url),
      stdio: 'pipe',
    });
    const { chrome, listeners } = browserHarness();
    const bundle = await readFile(join(output, 'chrome/background.bundle.js'), 'utf8');
    runInNewContext(bundle, { chrome, URL, crypto });
    assert.deepEqual(
      listeners.map(([name]) => name),
      ['message', 'installed', 'startup', 'alarm', 'tab-removed'],
    );
    const manifest = JSON.parse(await readFile(join(output, 'chrome/manifest.json'), 'utf8'));
    assert.deepEqual(manifest.background, { service_worker: 'background.bundle.js' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
