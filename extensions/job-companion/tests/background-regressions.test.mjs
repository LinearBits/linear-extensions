import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeCsvField } from '../background-helpers.js';

const JOB_URL = 'https://jobs.example.com/job/321';

// A service-worker stand-in: background.js registers its listeners on whatever
// `chrome` is global when it is imported.
async function startBackground(t, { storage, fetch, tabUrl, executeResult, permitted = false }) {
  let onMessage;
  const event = (capture) => ({
    addListener(listener) {
      if (capture) onMessage = listener;
    },
  });
  const originalChrome = globalThis.chrome;
  const originalFetch = globalThis.fetch;
  globalThis.chrome = {
    runtime: {
      id: 'linear-job-extension',
      getURL: (p = '') => `chrome-extension://linear-job-extension/${p}`,
      getManifest: () => ({ version: '0.5.0' }),
      onMessage: event(true),
      onInstalled: event(false),
      onStartup: event(false),
    },
    alarms: { create() {}, onAlarm: event(false) },
    tabs: { query: async () => [{ id: 42, url: tabUrl }], onRemoved: event(false) },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {}, async setTitle() {} },
    permissions: { contains: async () => permitted },
    scripting: {
      executeScript: async () => [{ result: executeResult }],
      getRegisteredContentScripts: async () => [],
    },
    storage: {
      local: {
        async get(key) {
          if (Array.isArray(key)) return Object.fromEntries(key.map((k) => [k, storage[k]]));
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
  globalThis.fetch = fetch;
  t.after(() => {
    if (originalChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = originalChrome;
    globalThis.fetch = originalFetch;
  });
  await import(`../background.js?regressions=${Date.now()}-${Math.random()}`);
  const popup = { id: 'linear-job-extension', url: 'chrome-extension://linear-job-extension/popup.html' };
  return (message, sender = popup) =>
    new Promise((resolve) => {
      onMessage(message, sender, resolve);
    });
}

test('a queued status outranks an older status the server still reports', async (t) => {
  const storage = {
    linearJobSettings: {
      apiBase: 'https://api.example.com',
      appBase: 'https://app.example.com',
      connectionToken: 'status-token',
    },
    linearJobOutbox: [
      {
        id: 'queued-status',
        kind: 'application-upsert',
        payload: {
          clientEventId: 'queued-status',
          url: JOB_URL,
          canonicalUrl: JOB_URL,
          status: 'applied',
          detection: { fingerprint: 'status-fingerprint' },
        },
        attempts: 1,
        nextAttemptAt: Date.now() + 60 * 60 * 1000,
        terminal: false,
        paused: false,
      },
    ],
    linearJobStatusCache: {
      'status-fingerprint': {
        status: 'applied',
        canonicalUrl: JOB_URL,
        fingerprint: 'status-fingerprint',
        updatedAt: new Date().toISOString(),
        queued: true,
      },
    },
  };
  const send = await startBackground(t, {
    storage,
    tabUrl: JOB_URL,
    executeResult: {
      url: JOB_URL,
      canonicalUrl: JOB_URL,
      embeddedAtsOrigins: [],
      fingerprint: 'status-fingerprint',
      title: 'Reliability Engineer',
      company: 'Linear Bits',
      description: 'Operate reliable systems for teams around the world.',
      ats: 'generic',
      detection: { method: 'dom', confidence: 0.9 },
    },
    fetch: async () => ({
      ok: true,
      status: 200,
      async json() {
        return { tracked: true, status: 'saved', application: { id: 'application-1', status: 'saved' } };
      },
    }),
  });

  const inspection = await send({ action: 'inspect' });
  assert.equal(inspection.status.status, 'applied');
  assert.equal(inspection.status.queued, true);
  assert.equal(storage.linearJobStatusCache['status-fingerprint'].status, 'applied');
});

test('in-page feed badges are keyed by the href the page sent, not the canonical URL', async (t) => {
  const sentHref = 'https://www.linkedin.com/jobs/view/42/?refId=abc&trackingId=xyz';
  const batchBodies = [];
  const send = await startBackground(t, {
    storage: {
      linearJobSettings: {
        apiBase: 'https://api.example.com',
        appBase: 'https://app.example.com',
        connectionToken: 'lj_ext_test',
      },
    },
    tabUrl: 'https://www.linkedin.com/jobs/search/',
    executeResult: [],
    permitted: true,
    fetch: async (url, options = {}) => {
      if (String(url).includes('/batch-status')) batchBodies.push(JSON.parse(options.body));
      return {
        ok: true,
        status: 200,
        async json() {
          return { matches: { 'https://linkedin.com/jobs/view/42': { tracked: true, status: 'applied' } } };
        },
      };
    },
  });

  const overlay = await send(
    { action: 'overlay:batchStatus', urls: [sentHref] },
    {
      id: 'linear-job-extension',
      frameId: 0,
      url: 'https://www.linkedin.com/jobs/search/',
      tab: { id: 42, url: 'https://www.linkedin.com/jobs/search/' },
    },
  );
  assert.equal(overlay.ok, true);
  assert.deepEqual(batchBodies.map((body) => body.urls), [['https://linkedin.com/jobs/view/42']]);
  assert.equal(overlay.statuses[sentHref]?.status, 'applied');
});

test('application CSV export neutralises cells a spreadsheet would run as formulas', () => {
  assert.equal(
    escapeCsvField('=HYPERLINK("https://evil.example","Apply")'),
    `"'=HYPERLINK(""https://evil.example"",""Apply"")"`,
  );
  assert.equal(escapeCsvField('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(escapeCsvField('Northwind, Inc.'), '"Northwind, Inc."');
  assert.equal(escapeCsvField('Senior Engineer'), 'Senior Engineer');
});
