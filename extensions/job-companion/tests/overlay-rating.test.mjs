import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { loadOverlay } from './overlayHarness.mjs';
const source = readFileSync(new URL('../job-overlay.js', import.meta.url), 'utf8');
const answer = (label) => ({
  ok: true,
  hasJob: true,
  pillEnabled: true,
  postingRating: { score: 50, label, level: 'unverified' },
});

function setup(t) {
  const window = new Window({ url: 'https://www.linkedin.com/jobs/view/1' });
  const pending = [];
  window.chrome = {
    runtime: {
      sendMessage: () => new Promise((resolve) => pending.push(resolve)),
      onMessage: { addListener() {}, removeListener() {} },
    },
  };
  const { controller, shadow } = loadOverlay(window, source);
  t.after(async () => {
    controller.teardown();
    await window.happyDOM.close();
  });
  return { window, pending, controller, shadow };
}

test('on-page rating discards late responses and hides old evidence during refresh', async (t) => {
  const { controller, pending, shadow } = setup(t);
  const first = controller.refresh();
  const second = controller.refresh();
  pending[1](answer('Newest job'));
  await second;
  assert.equal(shadow.getElementById('ljRatingBadge').textContent, '50/100 · Newest job');
  pending[0](answer('Old job'));
  await first;
  assert.equal(shadow.getElementById('ljRatingBadge').textContent, '50/100 · Newest job');
  const next = controller.refresh();
  assert.equal(shadow.querySelector('.lj-pill').hidden, true);
  pending[2]({ ok: false });
  await next;
  assert.equal(shadow.querySelector('.lj-pill').hidden, true);
});

test('LinkedIn navigation cannot display the previous job rating', async (t) => {
  const { window, controller, pending, shadow } = setup(t);
  const request = controller.refresh();
  window.happyDOM.setURL('https://www.linkedin.com/jobs/view/2');
  pending[0](answer('Wrong job'));
  await request;
  assert.equal(shadow.querySelector('.lj-pill').hidden, true);
});

test('page scripts can neither reach the overlay nor click it into autofill, save, or draft', async (t) => {
  const window = new Window({ url: 'https://jobs.example.com/apply/1' });
  const sent = [];
  window.chrome = {
    runtime: {
      sendMessage: async (message) => {
        sent.push(message.action);
        return { ok: true, filled: 0 };
      },
      onMessage: { addListener() {}, removeListener() {} },
    },
  };
  const { controller, host, shadow, mode } = loadOverlay(window, source);
  t.after(async () => {
    controller.teardown();
    await window.happyDOM.close();
  });
  assert.equal(mode, 'closed');
  assert.equal(host.shadowRoot, null);
  assert.equal(window.document.querySelector('.lj-pill, #ljMatchBadge, #ljWarmBadge'), null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  sent.length = 0;

  for (const id of ['ljFillBtn', 'ljSaveBtn', 'ljHighlightBtn', 'ljSnoozeBtn']) {
    shadow.getElementById(id).click();
  }
  shadow.querySelector('.lj-chip').click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(sent, []);

  const userClick = new window.MouseEvent('click', { bubbles: true });
  Object.defineProperty(userClick, 'isTrusted', { value: true });
  shadow.getElementById('ljFillBtn').dispatchEvent(userClick);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(sent, ['overlay:autofill']);
});
