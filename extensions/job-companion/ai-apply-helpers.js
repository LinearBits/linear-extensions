// Shared HTTP, tab navigation, state-event, and file-transfer helpers for ai-apply.js.
// scripts/build.mjs concatenates this file before ai-apply.js into the classic
// service-worker bundle, so exported names keep the AiApply / AI_APPLY prefix.

export const AI_APPLY_STATE_STORAGE_KEY = 'linearJobAiApply';
export const AI_APPLY_HOST_PERMISSION_ORIGIN = 'https://*/*';
export const AI_APPLY_NOTIF_PREFIX = 'linear-job-ai-apply-';
export const AI_APPLY_API_PREFIX = '/api/extension/v1';
export const AI_APPLY_MAX_RESUME_BYTES = 10 * 1024 * 1024;
export const AI_APPLY_MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const AI_APPLY_RUN_ID = /^[A-Za-z0-9_-]{1,80}$/;

export const AI_APPLY_PROVIDER_LABELS = Object.freeze({
  platform: 'LinearBits AI',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  xai: 'xAI',
  mistral: 'Mistral',
  groq: 'Groq',
  openrouter: 'OpenRouter',
});

export const AI_APPLY_DEFAULT_TIMING_VALUES = Object.freeze({
  settleIdleMs: 800,
  settleMaxMs: 15_000,
  runTimeoutMs: 8 * 60 * 1000,
  heartbeatMs: 45_000,
  heartbeatCheckMs: 15_000,
  verificationPollMs: 5_000,
  verificationTimeoutMs: 3 * 60 * 1000,
  verificationSkewMs: 30_000,
  tabPollMs: 250,
  tabLoadTimeoutMs: 30_000,
  navigationChangeMs: 5_000,
  progressWaitMs: 20_000,
  progressPollMs: 3_000,
  unknownRetryMs: 2_000,
  retryShortMs: 300,
  retryLongMs: 1_000,
  finishRetryMs: 1_000,
  requestTimeoutMs: 30_000,
  requestRetries: 2,
  resumeTimeoutMs: 60_000,
  creditPauseMs: 60 * 60 * 1000,
  pacingPauseMinMs: 30_000,
  pacingPauseMaxMs: 15 * 60 * 1000,
  maxRunsPerTick: 25,
});

export class AiApplyHttpError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'AiApplyHttpError';
    this.status = status;
  }
}

/** Control-flow signal: the run ended (or must end) for the given reason. */
export class AiApplyStop extends Error {
  constructor(kind) {
    super(`AI Apply stopped: ${kind}`);
    this.name = 'AiApplyStop';
    this.kind = kind;
  }
}

export function aiApplyIsRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function aiApplyText(value, max = 200) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return Array.from(String(value).replace(/\s+/g, ' ').trim()).slice(0, max).join('');
}

export function aiApplyClampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

export function aiApplyUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function aiApplyHttpsUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Page URL for events: origin + path, never the query string or fragment. */
export function aiApplyPageUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    if (!/^https?:$/.test(url.protocol)) return '';
    return `${url.origin}${url.pathname}`;
  } catch {
    return '';
  }
}

export function aiApplySafeMessage(value) {
  return aiApplyText(String(value || '').replace(/https?:\/\/\S+/g, '[url]'), 160);
}

export function aiApplyBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function aiApplyFilename(header, fallback) {
  const clean = (value) =>
    aiApplyText(
      String(value || '')
        .replace(/^["']|["']$/g, '')
        .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_'),
      120,
    );
  const raw = String(header || '');
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(raw);
  if (star) {
    try {
      const decoded = clean(decodeURIComponent(star[1].trim()));
      if (decoded) return decoded;
    } catch {
      // Fall through to the plain parameter.
    }
  }
  const plain = /filename\s*=\s*("([^"]+)"|[^;]+)/i.exec(raw);
  const name = plain ? clean(plain[2] || plain[1]) : '';
  return name || clean(fallback) || 'Resume.pdf';
}

export function aiApplyRetryableStatus(status) {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

export function createAiApplyTransport({
  api,
  timing,
  now,
  sleep,
  getSettings,
  readState,
  writeState,
  runnerId,
  onSubmitted,
}) {
  const jobTitle = (ctx) => aiApplyText(ctx.packet.job?.title, 120) || 'this job';
  const jobCompany = (ctx) => aiApplyText(ctx.packet.job?.company, 120) || 'the employer';
  const siteLabel = (ctx) => aiApplyText(ctx.packet.account?.siteLabel, 80) || 'the employer site';
  const profileOf = (ctx) => (aiApplyIsRecord(ctx.packet.profile) ? ctx.packet.profile : {});
  const coverLetterOf = (ctx) =>
    typeof ctx.packet.coverLetter === 'string' ? ctx.packet.coverLetter.trim() : '';

  async function request(
    path,
    { method = 'GET', body, allow = [], runnerId: scopedRunnerId } = {},
  ) {
    const settings = await getSettings();
    if (!settings?.connectionToken) {
      throw new AiApplyHttpError('Connect the extension with a token from Linear Job.', 401);
    }
    const headers = {
      Accept: 'application/json',
      Authorization: `Bearer ${settings.connectionToken}`,
    };
    if (scopedRunnerId) headers['X-AI-Apply-Runner-Id'] = scopedRunnerId;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(`${settings.apiBase}${AI_APPLY_API_PREFIX}${path}`, {
        method,
        credentials: 'omit',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timing.requestTimeoutMs),
      });
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      throw new AiApplyHttpError(
        timedOut ? 'Linear Job API request timed out.' : 'Linear Job API request failed.',
        timedOut ? 408 : 0,
      );
    }
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok && !allow.includes(response.status)) {
      throw new AiApplyHttpError(
        aiApplyText(data?.error || data?.message, 200) ||
          `Linear Job API returned HTTP ${response.status}.`,
        response.status,
      );
    }
    return { status: response.status, data };
  }

  /**
   * Run-scoped call. POST bodies carry this install's runner id, which must
   * still hold the run's lease. 409 means the run was canceled in the web app
   * or another runner took it over; a dropped or 5xx call is retried.
   */
  async function runRequest(ctx, path, options = {}) {
    const scopedRunnerId = ctx.runnerId || (await runnerId());
    const body =
      options.method === 'POST' && aiApplyIsRecord(options.body)
        ? { ...options.body, runnerId: scopedRunnerId }
        : options.body;
    for (let attempt = 0; ; attempt += 1) {
      try {
        const result = await request(`/ai-apply/runs/${encodeURIComponent(ctx.runId)}${path}`, {
          ...options,
          body,
          runnerId: scopedRunnerId,
          allow: [...(options.allow || []), 409],
        });
        if (result.status === 409) {
          ctx.canceled = true;
          throw new AiApplyStop('canceled');
        }
        return result;
      } catch (error) {
        if (error instanceof AiApplyStop || attempt >= timing.requestRetries) throw error;
        if (!aiApplyRetryableStatus(Number(error?.status ?? -1))) throw error;
        await sleep(timing.retryLongMs * (attempt + 1));
      }
    }
  }

  async function fetchStatus() {
    const { data } = await request('/ai-apply/status');
    const body = aiApplyIsRecord(data) ? data : {};
    const mode = body.mode === 'auto' || body.mode === 'hybrid' ? body.mode : 'manual';
    const status = {
      entitled: body.entitled !== false,
      enabled: body.enabled === true,
      mode,
      queued: Math.max(0, Number(body.queued) || 0),
      needsUser: Math.max(0, Number(body.needsUser) || 0),
      checkedAt: new Date(now()).toISOString(),
    };
    await writeState({ lastStatus: status });
    return status;
  }

  async function postFinish(runId, finishBody, last) {
    const body = { ...finishBody, runnerId: finishBody.runnerId || (await runnerId()) };
    await writeState({ pendingFinish: { runId, body }, ...(last ? { last } : {}) });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await request(`/ai-apply/runs/${encodeURIComponent(runId)}/finish`, {
          method: 'POST',
          body,
          allow: [409],
        });
        const state = await readState();
        if (state.pendingFinish?.runId === runId) await writeState({ pendingFinish: null });
        return true;
      } catch (error) {
        const status = Number(error?.status || 0);
        if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
        if (attempt < 2) await sleep(timing.finishRetryMs * (attempt + 1));
      }
    }
    // Delivered on the next tick so the server is never left with a dangling lease.
    await writeState({ pendingFinish: { runId, body } });
    return false;
  }

  function publicActive(ctx) {
    return {
      runId: ctx.runId,
      title: jobTitle(ctx),
      company: jobCompany(ctx),
      step: ctx.stepText,
      stepKind: ctx.lastStep || 'open',
      pages: ctx.pages || 0,
      filledCount: ctx.filled?.size || 0,
      url: aiApplyPageUrl(ctx.inspectedHref || ctx.applyUrl),
      startedAt: new Date(ctx.startedAt).toISOString(),
    };
  }

  async function persistActive(ctx) {
    // Never persists the packet: it carries the site password.
    await writeState({ active: { ...publicActive(ctx), tabId: ctx.tabId || 0 } }).catch(() => {});
  }

  async function setRunBadge(ctx, active) {
    const action = api.action;
    if (!action?.setBadgeText) return;
    try {
      if (active) {
        await action.setBadgeText({ text: 'AI' });
        await action.setBadgeBackgroundColor?.({ color: '#7257d8' });
        await action.setTitle?.({ title: `AI Apply: ${jobTitle(ctx)} at ${jobCompany(ctx)}` });
      } else {
        await action.setBadgeText({ text: '' });
        await action.setTitle?.({ title: 'Job Companion' });
      }
    } catch {
      // Badge updates are cosmetic.
    }
  }

  function assertLive(ctx) {
    if (ctx.canceled) throw new AiApplyStop('canceled');
    if (ctx.closedByUser) throw new AiApplyStop('closed');
    if (ctx.stopRequested) throw new AiApplyStop('stopped');
    if (now() > ctx.deadline) throw new AiApplyStop('timeout');
  }

  async function tabMissing(ctx) {
    if (!ctx.tabId) return true;
    try {
      await api.tabs.get(ctx.tabId);
      return false;
    } catch {
      return true;
    }
  }

  function markClosed(ctx) {
    if (!ctx.closingSelf) ctx.closedByUser = true;
    return new AiApplyStop('closed');
  }

  async function currentTab(ctx) {
    try {
      return await api.tabs.get(ctx.tabId);
    } catch {
      return null;
    }
  }

  async function waitForTab(ctx, previousUrl = '') {
    const until = now() + timing.tabLoadTimeoutMs;
    const changeBy = now() + timing.navigationChangeMs;
    for (;;) {
      assertLive(ctx);
      const tab = await currentTab(ctx);
      if (!tab) throw markClosed(ctx);
      const nonBlank = Boolean(tab.url && tab.url !== 'about:blank');
      const changed = !previousUrl ? nonBlank : tab.url !== previousUrl && nonBlank;
      if ((changed || now() >= changeBy) && tab.status !== 'loading' && nonBlank) return tab;
      if (now() >= until) return tab;
      await sleep(timing.tabPollMs);
    }
  }

  async function navigate(ctx, url) {
    const tab = await currentTab(ctx);
    if (!tab) throw markClosed(ctx);
    await api.tabs.update(ctx.tabId, { url });
    await waitForTab(ctx, tab.url || '');
  }

  async function closeTab(ctx) {
    if (!ctx.tabId) return;
    ctx.closingSelf = true;
    try {
      await api.tabs.remove(ctx.tabId);
    } catch {
      // Already closed.
    }
  }

  async function focusTab(ctx) {
    try {
      const tab = await api.tabs.update(ctx.tabId, { active: true });
      const windowId = tab?.windowId || ctx.windowId;
      if (windowId && api.windows?.update) await api.windows.update(windowId, { focused: true });
    } catch {
      // The notification still points the user at the tab.
    }
  }

  async function focusTabTarget(target) {
    if (!target?.tabId) return false;
    try {
      await api.tabs.update(target.tabId, { active: true });
      if (target.windowId && api.windows?.update) {
        await api.windows.update(target.windowId, { focused: true });
      }
      return true;
    } catch {
      return false;
    }
  }

  async function notifyNeedsUser(ctx) {
    const id = `${AI_APPLY_NOTIF_PREFIX}${ctx.runId}`;
    try {
      const state = await readState();
      const needsUser = aiApplyIsRecord(state.needsUser) ? state.needsUser : {};
      const entries = Object.entries(needsUser).slice(-19);
      await writeState({
        needsUser: Object.fromEntries([
          ...entries,
          [id, { tabId: ctx.tabId, windowId: ctx.windowId || 0, allowedOrigins: [...(ctx.allowedOrigins || [])] }],
        ]),
      });
      await api.notifications?.create?.(id, {
        type: 'basic',
        iconUrl: api.runtime?.getURL?.('icons/icon128.png') || '',
        title: 'Linear Job AI Apply',
        message: `AI Apply needs you to finish ${jobTitle(ctx)} at ${jobCompany(ctx)}`,
        priority: 2,
        requireInteraction: true,
      });
    } catch {
      // Focusing the tab already happened.
    }
  }

  async function recordRecentEvent(ctx, step, detail, pageUrl = '') {
    try {
      const prev = await readState();
      const list = Array.isArray(prev.recentEvents) ? prev.recentEvents.slice(-11) : [];
      list.push({
        runId: ctx.runId,
        title: jobTitle(ctx),
        company: jobCompany(ctx),
        step: aiApplyText(step, 40),
        detail: aiApplyText(detail, 160),
        url: pageUrl || '',
        at: new Date(now()).toISOString(),
      });
      await writeState({ recentEvents: list });
    } catch {
      // Event timeline is non-critical.
    }
  }

  async function sendEvent(ctx, step, detail, providers = [], required = false) {
    ctx.eventInFlight = (ctx.eventInFlight || 0) + 1;
    const tab = ctx.tabId ? await currentTab(ctx) : null;
    const cleanUrl = aiApplyPageUrl(tab?.url);
    ctx.stepText = aiApplyText(detail, 160);
    ctx.lastEventAt = now();
    try {
      try {
        const { data } = await runRequest(ctx, '/events', {
          method: 'POST',
          body: {
            step,
            detail: aiApplyText(detail, 200),
            url: cleanUrl,
            ...(providers.length ? { providers } : {}),
          },
        });
        ctx.lastEventAt = now();
        ctx.lastStep = step;
        if (typeof data?.leaseExpiresAt === 'string') ctx.leaseExpiresAt = data.leaseExpiresAt;
      } catch (error) {
        if (error instanceof AiApplyStop || required) throw error;
        // A missed event costs one heartbeat; the next event or heartbeat catches up.
      }
      await recordRecentEvent(ctx, step, detail, cleanUrl);
      await persistActive(ctx);
    } finally {
      ctx.eventInFlight = Math.max(0, (ctx.eventInFlight || 1) - 1);
    }
  }

  async function heartbeat(ctx) {
    if (
      ctx.finished ||
      ctx.heartbeatBusy ||
      ctx.eventInFlight > 0 ||
      now() - ctx.lastEventAt < timing.heartbeatMs
    )
      return;
    ctx.heartbeatBusy = true;
    try {
      await sendEvent(
        ctx,
        ctx.lastStep || 'open',
        ctx.stepText || 'Still working on this application',
      );
    } finally {
      ctx.heartbeatBusy = false;
    }
  }

  async function checkpoint(ctx) {
    assertLive(ctx);
    await heartbeat(ctx);
  }

  async function finish(ctx, outcome, reason = '', confirmation = '', meta = {}) {
    if (ctx.finished) return;
    ctx.finished = true;
    const confirmationUrl = aiApplyPageUrl(meta?.url || ctx.inspectedHref || '');
    const confirmationSnippet = aiApplyText(meta?.snippet || confirmation, 500);
    const body = {
      outcome,
      reason: aiApplyText(reason, 200),
      confirmation: aiApplyText(confirmation, 500),
      ...(outcome === 'submitted' && confirmationUrl ? { confirmationUrl } : {}),
      ...(outcome === 'submitted' && confirmationSnippet ? { confirmationSnippet } : {}),
    };
    await postFinish(ctx.runId, body, {
      runId: ctx.runId,
      title: jobTitle(ctx),
      company: jobCompany(ctx),
      outcome,
      reason: body.reason,
      at: new Date(now()).toISOString(),
    });
    await recordRecentEvent(ctx, outcome, body.reason || `Run finished: ${outcome}`);
  }

  async function handOff(ctx, reason, step, detail) {
    await sendEvent(ctx, step, detail);
    await finish(ctx, 'needs_user', reason, '');
    await focusTab(ctx);
    await notifyNeedsUser(ctx);
    throw new AiApplyStop('handoff');
  }

  async function finishFailed(ctx, reason, detail) {
    await sendEvent(ctx, 'error', detail);
    await finish(ctx, 'failed', reason, '');
    await closeTab(ctx);
    throw new AiApplyStop('finished');
  }

  async function finishSubmitted(ctx, confirmation, meta = {}) {
    await sendEvent(ctx, 'confirm', 'Application submitted');
    await finish(ctx, 'submitted', '', confirmation || 'Application submitted', meta);
    if (onSubmitted) {
      await Promise.resolve(
        onSubmitted({ runId: ctx.runId, title: jobTitle(ctx), company: jobCompany(ctx) }),
      ).catch(() => {});
    }
    await closeTab(ctx);
    throw new AiApplyStop('finished');
  }

  async function beginTransition(ctx) {
    if (ctx.pages >= ctx.maxPages) {
      await finishFailed(ctx, 'max-pages', `Stopped after ${ctx.maxPages} pages`);
    }
    ctx.pages += 1;
    ctx.lastActionAt = now();
  }

  async function downloadBinaryAttachment(ctx, { path, accept, maxBytes, tooLargeMessage, errorPrefix }) {
    const settings = await getSettings();
    let response;
    try {
      response = await fetch(`${settings.apiBase}${AI_APPLY_API_PREFIX}${path}`, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          Accept: accept,
          Authorization: `Bearer ${settings.connectionToken}`,
          'X-AI-Apply-Runner-Id': ctx.runnerId || (await runnerId()),
        },
        signal: AbortSignal.timeout(timing.resumeTimeoutMs),
      });
    } catch {
      throw new AiApplyHttpError(`${errorPrefix} download failed.`, 0);
    }
    if (response.status === 409) {
      ctx.canceled = true;
      throw new AiApplyStop('canceled');
    }
    if (!response.ok) {
      throw new AiApplyHttpError(`${errorPrefix} download failed (HTTP ${response.status}).`, response.status);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > maxBytes) {
      throw new AiApplyHttpError(tooLargeMessage, 413);
    }
    return { response, bytes };
  }

  async function photoFile(ctx) {
    if (ctx.photoFile) return ctx.photoFile;
    const { response, bytes } = await downloadBinaryAttachment(ctx, {
      path: `/ai-apply/runs/${encodeURIComponent(ctx.runId)}/photo`,
      accept: 'image/*',
      maxBytes: AI_APPLY_MAX_PHOTO_BYTES,
      tooLargeMessage: 'The photo is empty or too large.',
      errorPrefix: 'Photo',
    });
    const type =
      aiApplyText(String(response.headers.get('content-type') || '').split(';')[0], 100) ||
      'image/jpeg';
    ctx.photoFile = {
      role: 'photo',
      name: aiApplyFilename(response.headers.get('content-disposition'), 'Photo.jpg'),
      type,
      base64: aiApplyBase64(bytes),
    };
    return ctx.photoFile;
  }

  async function resumeFile(ctx) {
    if (ctx.resumeFile) return ctx.resumeFile;
    const meta = aiApplyIsRecord(ctx.packet.resume) ? ctx.packet.resume : {};
    const expectedPath = `/ai-apply/runs/${encodeURIComponent(ctx.runId)}/resume`;
    const path = meta.path === expectedPath ? meta.path : expectedPath;
    const { response, bytes } = await downloadBinaryAttachment(ctx, {
      path,
      accept: '*/*',
      maxBytes: AI_APPLY_MAX_RESUME_BYTES,
      tooLargeMessage: 'The résumé file is empty or too large.',
      errorPrefix: 'Résumé',
    });
    ctx.resumeFile = {
      role: 'resume',
      name: aiApplyFilename(
        response.headers.get('content-disposition'),
        meta.filename || 'Resume.pdf',
      ),
      type:
        aiApplyText(String(response.headers.get('content-type') || '').split(';')[0], 100) ||
        aiApplyText(meta.contentType, 100) ||
        'application/pdf',
      base64: aiApplyBase64(bytes),
    };
    return ctx.resumeFile;
  }

  return {
    jobTitle,
    jobCompany,
    siteLabel,
    profileOf,
    coverLetterOf,
    request,
    runRequest,
    fetchStatus,
    postFinish,
    publicActive,
    persistActive,
    setRunBadge,
    assertLive,
    checkpoint,
    tabMissing,
    markClosed,
    currentTab,
    waitForTab,
    navigate,
    closeTab,
    focusTab,
    focusTabTarget,
    sendEvent,
    heartbeat,
    finish,
    handOff,
    finishFailed,
    finishSubmitted,
    beginTransition,
    photoFile,
    resumeFile,
  };
}
