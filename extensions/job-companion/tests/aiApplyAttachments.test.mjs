import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_APPLY_MAX_PHOTO_BYTES,
  AI_APPLY_MAX_RESUME_BYTES,
  AiApplyStop,
  createAiApplyTransport,
} from '../ai-apply-helpers.js';

const transport = () => createAiApplyTransport({
  timing: { resumeTimeoutMs: 1000 },
  getSettings: async () => ({ apiBase: 'https://jobs.test', connectionToken: 'fixture-token' }),
});

const context = () => ({ runId: 'run-1', runnerId: 'runner-1', packet: {} });

for (const [method, role, contentType, maxBytes, errorMessage] of [
  ['photoFile', 'photo', 'image/png', AI_APPLY_MAX_PHOTO_BYTES, 'The photo is empty or too large.'],
  ['resumeFile', 'resume', 'application/pdf', AI_APPLY_MAX_RESUME_BYTES, 'The résumé file is empty or too large.'],
]) {
  test(`${role} attachments retain scoped authorization and are cached per run`, async (t) => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      requests.push({ url, options });
      return new Response(Uint8Array.of(1, 2, 3), {
        headers: { 'Content-Type': contentType, 'Content-Disposition': 'attachment; filename="upload.bin"' },
      });
    });
    const ctx = context();
    const client = transport();
    const attachment = await client[method](ctx);
    assert.deepEqual(attachment, { role, name: 'upload.bin', type: contentType, base64: 'AQID' });
    assert.strictEqual(await client[method](ctx), attachment);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, `https://jobs.test/api/extension/v1/ai-apply/runs/run-1/${role}`);
    assert.equal(requests[0].options.credentials, 'omit');
    assert.equal(requests[0].options.headers.Authorization, 'Bearer fixture-token');
    assert.equal(requests[0].options.headers['X-AI-Apply-Runner-Id'], 'runner-1');
  });

  for (const size of [0, maxBytes + 1]) {
    test(`${role} attachments reject ${size ? 'oversized' : 'empty'} downloads`, async (t) => {
      t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(size)));
      const ctx = context();
      await assert.rejects(transport()[method](ctx), { status: 413, message: errorMessage });
      assert.equal(ctx[method], undefined);
    });
  }

  test(`${role} attachment conflicts cancel the run`, async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 409 }));
    const ctx = context();
    await assert.rejects(transport()[method](ctx), AiApplyStop);
    assert.equal(ctx.canceled, true);
  });
}
