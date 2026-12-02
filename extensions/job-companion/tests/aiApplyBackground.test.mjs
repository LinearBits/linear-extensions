import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const popupSender = { id: 'linear-job-extension', url: 'chrome-extension://linear-job-extension/popup.html' };

function chromeMock({ permission = false, storage = {} } = {}) {
  const listeners = {};
  const alarms = [];
  const event = (name) => ({
    addListener(listener) {
      listeners[name] = listener;
    },
  });
  const chrome = {
    runtime: {
      id: 'linear-job-extension',
      getURL: (file = '') => `chrome-extension://linear-job-extension/${file}`,
      getManifest: () => ({ version: '0.4.0' }),
      onMessage: event('message'),
      onInstalled: event('installed'),
      onStartup: event('startup'),
    },
    alarms: {
      create(name, info) {
        alarms.push([name, info]);
      },
      async clear() {
        return true;
      },
      onAlarm: event('alarm'),
    },
    tabs: { onRemoved: event('tab-removed'), onCreated: event('tab-created') },
    notifications: { onClicked: event('notification-clicked') },
    permissions: {
      async contains({ origins }) {
        return permission && origins.every((origin) => origin === 'https://*/*');
      },
    },
    storage: {
      local: {
        async get(key) {
          if (typeof key === 'string') return { [key]: storage[key] };
          return { ...storage };
        },
        async set(values) {
          Object.assign(storage, values);
        },
        async remove(key) {
          delete storage[key];
        },
      },
    },
  };
  const send = (message, sender = popupSender) =>
    new Promise((resolve) => listeners.message(message, sender, resolve));
  return { chrome, listeners, alarms, storage, send };
}

test('background exposes AI Apply state and toggling only to extension pages, gated on host permission', async (t) => {
  const originalChrome = globalThis.chrome;
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init = {}) => {
    requests.push([init.method || 'GET', String(url), init.headers?.Authorization]);
    return new Response(JSON.stringify({ enabled: true, mode: 'manual', queued: 0, needsUser: 2 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  t.after(() => {
    globalThis.chrome = originalChrome;
    globalThis.fetch = originalFetch;
  });
  const mock = chromeMock({
    storage: {
      linearJobSettings: {
        apiBase: 'https://api.example.com',
        appBase: 'https://app.example.com/jobs',
        connectionToken: 'ljx_secret',
      },
    },
  });
  globalThis.chrome = mock.chrome;
  await import(`../background.js?ai-apply=${Date.now()}`);
  assert.deepEqual(Object.keys(mock.listeners).sort(), [
    'alarm',
    'installed',
    'message',
    'notification-clicked',
    'startup',
    'tab-created',
    'tab-removed',
  ]);

  const initial = await mock.send({ action: 'aiApply:getState' });
  assert.equal(initial.ok, true);
  assert.equal(initial.enabled, false, 'the runner is off by default');
  assert.equal(initial.permission, false);
  assert.equal(initial.appUrl, 'https://app.example.com/jobs/apply/ai');
  assert.deepEqual(requests, []);

  const denied = await mock.send({ action: 'aiApply:setEnabled', enabled: true });
  assert.equal(denied.ok, false);
  assert.match(denied.error, /HTTPS sites/);
  assert.equal(mock.storage.linearJobAiApply?.enabled, undefined);

  const fromPage = await mock.send(
    { action: 'aiApply:setEnabled', enabled: true },
    { id: 'linear-job-extension', tab: { id: 9 }, url: 'https://evil.example.com/' },
  );
  assert.deepEqual(fromPage, { ok: false, error: 'Unauthorized sender.' });

  mock.chrome.permissions.contains = async ({ origins }) => origins.every((origin) => origin === 'https://*/*');
  const enabled = await mock.send({ action: 'aiApply:setEnabled', enabled: true });
  assert.equal(enabled.ok, true);
  assert.equal(enabled.enabled, true);
  assert.deepEqual(mock.alarms.at(-1), ['linear-job-ai-apply', { periodInMinutes: 1 }]);
  assert.match(mock.storage.linearJobAiApply.runnerId, /^[0-9a-f-]{36}$/);

  // The alarm drives the queue: status first, and nothing is claimed when the queue is empty.
  requests.length = 0;
  mock.listeners.alarm({ name: 'linear-job-ai-apply' });
  for (let attempt = 0; attempt < 50 && !requests.length; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(requests, [['GET', 'https://api.example.com/api/extension/v1/ai-apply/status', 'Bearer ljx_secret']]);

  const refreshed = await mock.send({ action: 'aiApply:getState', refresh: true });
  assert.deepEqual(
    { enabled: refreshed.status.enabled, mode: refreshed.status.mode, queued: refreshed.status.queued, needsUser: refreshed.status.needsUser },
    { enabled: true, mode: 'manual', queued: 0, needsUser: 2 },
  );
  const off = await mock.send({ action: 'aiApply:setEnabled', enabled: false });
  assert.equal(off.enabled, false);
});

test('the service-worker bundle concatenates the AI Apply modules without name collisions', async () => {
  const build = await readFile(path.join(root, 'scripts/build.mjs'), 'utf8');
  const order = ['stripModuleSyntax(fill)', 'stripModuleSyntax(extract)', 'stripModuleSyntax(aiApplyPage)', 'stripModuleSyntax(aiApplyHelpers)', 'stripModuleSyntax(aiApply)', 'stripModuleSyntax(backgroundHelpers)', 'stripModuleSyntax(backgroundOutbox)', 'stripModuleSyntax(backgroundTracking)', 'stripModuleSyntax(backgroundFeatures)', 'stripModuleSyntax(backgroundSurfaces)', 'stripModuleSyntax(background)'];
  const positions = order.map((entry) => build.indexOf(entry));
  assert.ok(positions.every((position) => position >= 0), 'build.mjs bundles every module');
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, 'modules are bundled in dependency order');

  // Same transform as scripts/build.mjs.
  const strip = (source) => source.replace(/^import\s+[^;]+;\s*$/gm, '').replace(/^export\s+/gm, '');
  const sources = await Promise.all(
    [
      'fill.js',
      'extract.js',
      'ai-apply-page.js',
      'ai-apply-helpers.js',
      'ai-apply.js',
      'background-helpers.js',
      'background-outbox.js',
      'background-tracking.js',
      'background-features.js',
      'background-surfaces.js',
      'background.js',
    ].map((file) =>
      readFile(path.join(root, file), 'utf8'),
    ),
  );
  const bundle = sources.map(strip).join('\n');
  assert.doesNotMatch(bundle, /^\s*(import|export)\s/m);
  const mock = chromeMock();
  const context = vm.createContext({
    chrome: mock.chrome,
    console,
    URL,
    AbortSignal,
    TextEncoder,
    btoa,
    crypto: globalThis.crypto,
    fetch: async () => new Response('{}'),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  });
  new vm.Script(bundle, { filename: 'background.bundle.js' }).runInContext(context);
  assert.ok(mock.listeners.message && mock.listeners.alarm && mock.listeners['tab-created']);
  assert.equal(typeof context.aiApplyPageAction, 'function');
});

test('bridge:focusRunTab activates a saved blocker tab and window when available', async (t) => {
  const originalChrome = globalThis.chrome;
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.chrome = originalChrome;
    globalThis.fetch = originalFetch;
  });
  const updatedTabs = [];
  const updatedWindows = [];
  const mock = chromeMock({
    storage: {
      linearJobSettings: {
        apiBase: 'https://api.example.com',
        appBase: 'https://linearbits.com/jobs',
        connectionToken: 'ljx_secret',
      },
      linearJobAiApply: {
        enabled: true,
        needsUser: {
          'linear-job-ai-apply-run-99': { tabId: 42, windowId: 7 },
        },
      },
    },
  });
  mock.chrome.tabs.update = async (tabId, props) => {
    updatedTabs.push([tabId, props]);
    return { id: tabId };
  };
  mock.chrome.windows = {
    update: async (windowId, props) => {
      updatedWindows.push([windowId, props]);
      return { id: windowId };
    },
  };
  globalThis.chrome = mock.chrome;
  globalThis.fetch = async () => new Response('{}', { status: 200 });
  await import(`../background.js?focus-tab=${Date.now()}`);
  const bridgeSender = {
    id: 'linear-job-extension',
    frameId: 0,
    url: 'https://linearbits.com/jobs/apply/ai',
    tab: { id: 1, url: 'https://linearbits.com/jobs/apply/ai' },
  };
  const res = await mock.send({ action: 'bridge:focusRunTab', runId: 'run-99' }, bridgeSender);
  assert.equal(res.ok, true);
  assert.equal(res.focused, true);
  assert.deepEqual(updatedTabs, [[42, { active: true }]]);
  assert.deepEqual(updatedWindows, [[7, { focused: true }]]);

  const missing = await mock.send({ action: 'bridge:focusRunTab', runId: 'missing' }, bridgeSender);
  assert.equal(missing.ok, true);
  assert.equal(missing.focused, false);

  const telemetry = await mock.send({ action: 'bridge:getTelemetry' }, bridgeSender);
  assert.equal(telemetry.ok, true);
  assert.equal(telemetry.telemetry.enabled, true);
  assert.deepEqual(telemetry.telemetry.recentEvents, []);

  const missingSnap = await mock.send({ action: 'bridge:getRunSnapshot', runId: 'missing' }, bridgeSender);
  assert.equal(missingSnap.ok, true);
  assert.equal(missingSnap.snapshot, null);
});

test('refuses to enable AI Apply runner when status reports entitled false', async (t) => {
  const originalChrome = globalThis.chrome;
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.chrome = originalChrome;
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ enabled: false, entitled: false, mode: 'manual', queued: 1, needsUser: 0 }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  const mock = chromeMock({
    permission: true,
    storage: {
      linearJobSettings: {
        apiBase: 'https://api.example.com',
        appBase: 'https://app.example.com/jobs',
        connectionToken: 'ljx_secret',
      },
    },
  });
  globalThis.chrome = mock.chrome;
  await import(`../background.js?ai-apply-pro=${Date.now()}`);
  const res = await mock.send({ action: 'aiApply:setEnabled', enabled: true });
  assert.equal(res.ok, false);
  assert.match(res.error, /Pro/i);
  assert.equal(mock.storage.linearJobAiApply?.enabled, false);
  assert.equal(mock.storage.linearJobAiApply?.pauseReason, 'pro');
});
