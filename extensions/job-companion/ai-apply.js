// AI Apply runner. When the user turns it on, it claims queued runs from Linear
// Job one at a time, drives a background tab through the employer's apply flow
// with the page routine (ai-apply-page.js) plus the shared autofill (fill.js),
// and reports every step, account, verification and outcome to the server.
//
// scripts/build.mjs concatenates this file into the classic service-worker
// bundle, so every top-level name carries an aiApply / AI_APPLY prefix.

import { fillFormFromVault } from './fill.js';
import { aiApplyPageAction } from './ai-apply-page.js';

export const AI_APPLY_ALARM = 'linear-job-ai-apply';
export const AI_APPLY_STATE_KEY = 'linearJobAiApply';
export const AI_APPLY_HOST_PERMISSION = 'https://*/*';
export const AI_APPLY_NOTIFICATION_PREFIX = 'linear-job-ai-apply-';
const AI_APPLY_API_PREFIX = '/api/extension/v1';
const AI_APPLY_MAX_RESUME_BYTES = 10 * 1024 * 1024;
const AI_APPLY_MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const AI_APPLY_RUN_ID = /^[A-Za-z0-9_-]{1,80}$/;
const AI_APPLY_PROVIDER_LABELS = Object.freeze({
  platform: 'LinearBits AI',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  xai: 'xAI',
  mistral: 'Mistral',
  groq: 'Groq',
  openrouter: 'OpenRouter',
});
export const AI_APPLY_DEFAULT_TIMING = Object.freeze({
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

class AiApplyHttpError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'AiApplyHttpError';
    this.status = status;
  }
}

/** Control-flow signal: the run ended (or must end) for the given reason. */
class AiApplyStop extends Error {
  constructor(kind) {
    super(`AI Apply stopped: ${kind}`);
    this.name = 'AiApplyStop';
    this.kind = kind;
  }
}

function aiApplyIsRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function aiApplyText(value, max = 200) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return Array.from(String(value).replace(/\s+/g, ' ').trim()).slice(0, max).join('');
}

function aiApplyClampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function aiApplyUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function aiApplyHttpsUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Page URL for events: origin + path, never the query string or fragment. */
function aiApplyPageUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    if (!/^https?:$/.test(url.protocol)) return '';
    return `${url.origin}${url.pathname}`;
  } catch {
    return '';
  }
}

function aiApplySafeMessage(value) {
  return aiApplyText(String(value || '').replace(/https?:\/\/\S+/g, '[url]'), 160);
}

function aiApplyBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function aiApplyFilename(header, fallback) {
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

/**
 * @param {object} deps
 * @param {object} deps.extensionApi chrome.* (or a test double)
 * @param {() => Promise<{apiBase: string, appBase: string, connectionToken: string}>} deps.getSettings
 * @param {() => Promise<Array>} [deps.getCustomFieldRules]
 * @param {object} [deps.timing] overrides for AI_APPLY_DEFAULT_TIMING
 */
export function createAiApplyRunner(deps = {}) {
  const api = deps.extensionApi || globalThis.chrome;
  const timing = {
    ...AI_APPLY_DEFAULT_TIMING,
    ...(aiApplyIsRecord(deps.timing) ? deps.timing : {}),
  };
  const now = typeof deps.now === 'function' ? deps.now : () => Date.now();
  const sleep =
    typeof deps.sleep === 'function'
      ? deps.sleep
      : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const getSettings = deps.getSettings;
  const getCustomFieldRules =
    typeof deps.getCustomFieldRules === 'function' ? deps.getCustomFieldRules : async () => [];
  const onSubmitted = typeof deps.onSubmitted === 'function' ? deps.onSubmitted : null;
  let current = null;
  let tickPromise = null;
  let writeChain = Promise.resolve();

  // ------------------------------------------------------------ local state
  async function readState() {
    const stored = await api.storage.local.get(AI_APPLY_STATE_KEY);
    return aiApplyIsRecord(stored?.[AI_APPLY_STATE_KEY]) ? stored[AI_APPLY_STATE_KEY] : {};
  }

  // Serialized so a heartbeat's write never reverts a concurrent finish/last/pendingFinish write.
  function writeState(patch) {
    const run = writeChain.then(async () => {
      const next = { ...(await readState()), ...patch };
      await api.storage.local.set({ [AI_APPLY_STATE_KEY]: next });
      return next;
    });
    writeChain = run.catch(() => undefined);
    return run;
  }

  async function runnerId() {
    const state = await readState();
    if (typeof state.runnerId === 'string' && state.runnerId) return state.runnerId;
    const id = aiApplyUuid();
    await writeState({ runnerId: id });
    return id;
  }

  async function hasPermission() {
    if (!api.permissions?.contains) return false;
    try {
      return Boolean(await api.permissions.contains({ origins: [AI_APPLY_HOST_PERMISSION] }));
    } catch {
      return false;
    }
  }

  // ------------------------------------------------------------ http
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

  const retryableStatus = (status) =>
    status === 0 || status === 408 || status === 429 || status >= 500;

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
        if (!retryableStatus(Number(error?.status ?? -1))) throw error;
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

  // ------------------------------------------------------------ run helpers
  const jobTitle = (ctx) => aiApplyText(ctx.packet.job?.title, 120) || 'this job';
  const jobCompany = (ctx) => aiApplyText(ctx.packet.job?.company, 120) || 'the employer';
  const siteLabel = (ctx) => aiApplyText(ctx.packet.account?.siteLabel, 80) || 'the employer site';
  const profileOf = (ctx) => (aiApplyIsRecord(ctx.packet.profile) ? ctx.packet.profile : {});
  const coverLetterOf = (ctx) =>
    typeof ctx.packet.coverLetter === 'string' ? ctx.packet.coverLetter.trim() : '';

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

  async function checkpoint(ctx) {
    assertLive(ctx);
    await heartbeat(ctx);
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

  async function notifyNeedsUser(ctx) {
    const id = `${AI_APPLY_NOTIFICATION_PREFIX}${ctx.runId}`;
    try {
      const state = await readState();
      const needsUser = aiApplyIsRecord(state.needsUser) ? state.needsUser : {};
      const entries = Object.entries(needsUser).slice(-19);
      await writeState({
        needsUser: Object.fromEntries([
          ...entries,
          [id, { tabId: ctx.tabId, windowId: ctx.windowId || 0 }],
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

  // ------------------------------------------------------------ page calls
  async function assertInspectedPage(ctx, command) {
    const tab = await currentTab(ctx);
    if (!tab) throw markClosed(ctx);
    const url = aiApplyHttpsUrl(tab.url);
    if (!url || url.href !== ctx.inspectedHref || !ctx.allowedOrigins.has(url.origin)) {
      await handOff(
        ctx,
        command === 'account' ? 'account-site' : 'changed-page',
        'error',
        'The application page changed before AI Apply could continue',
      );
    }
  }

  // After a click took the injected script with it: navigated when the URL
  // changed, or when the same URL now holds a new document (a form posted and
  // redirected back to its own page); uncertain otherwise.
  async function navigationOutcome(ctx, tab) {
    if (tab?.url !== ctx.inspectedHref) return { navigated: true };
    if (!ctx.inspectedTimeOrigin) return { uncertain: true };
    try {
      await waitForTab(ctx);
      const [probe] = await api.scripting.executeScript({
        target: { tabId: ctx.tabId },
        func: () => performance.timeOrigin,
      });
      const origin = probe?.result;
      if (typeof origin === 'number' && origin !== ctx.inspectedTimeOrigin) {
        return { navigated: true };
      }
    } catch (error) {
      if (error instanceof AiApplyStop) throw error;
    }
    return { uncertain: true };
  }

  async function page(ctx, command, input = {}, { navigation = false } = {}) {
    const args = [
      command,
      {
        ...input,
        settleIdleMs: timing.settleIdleMs,
        settleMaxMs: timing.settleMaxMs,
        expectedUrl: ctx.inspectedHref || '',
        allowedOrigins: [...ctx.allowedOrigins],
      },
    ];
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      assertLive(ctx);
      try {
        if (command !== 'inspect') await assertInspectedPage(ctx, command);
        const injected = api.scripting.executeScript({
          target: { tabId: ctx.tabId },
          func: aiApplyPageAction,
          args,
        });
        let outcome;
        const previousHref = ctx.inspectedHref || '';
        if (navigation) {
          let finished = false;
          const observed = (async () => {
            const until = now() + timing.tabLoadTimeoutMs;
            while (!finished && now() < until) {
              assertLive(ctx);
              const tab = await currentTab(ctx);
              if (!tab) return { closed: true };
              if (tab.url !== previousHref) return { navigated: true, previousHref };
              await sleep(timing.tabPollMs);
            }
            return { uncertain: true };
          })();
          try {
            outcome = await Promise.race([injected.then((results) => ({ results })), observed]);
          } finally {
            finished = true;
          }
        } else {
          outcome = { results: await injected };
        }
        if (outcome.closed) throw markClosed(ctx);
        if (outcome.navigated || outcome.uncertain) return outcome;
        const results = outcome.results;
        const result = results?.[0]?.result;
        if (aiApplyIsRecord(result)) {
          if (command === 'inspect') {
            const inspected = aiApplyHttpsUrl(result.pageHref);
            if (!inspected || !ctx.allowedOrigins.has(inspected.origin)) {
              await handOff(
                ctx,
                'changed-page',
                'error',
                'The application opened on an unrecognized site',
              );
            }
            ctx.inspectedHref = result.pageHref;
            ctx.inspectedTimeOrigin = typeof result.timeOrigin === 'number' ? result.timeOrigin : 0;
          } else if (result.reason === 'origin') {
            await handOff(
              ctx,
              command === 'account' ? 'account-site' : 'changed-page',
              'error',
              'The application page changed before AI Apply could continue',
            );
          }
          return result;
        }
        if (navigation) {
          const tab = await currentTab(ctx);
          return navigationOutcome(ctx, tab);
        }
      } catch (error) {
        if (error instanceof AiApplyStop) throw error;
        lastError = error;
        if (await tabMissing(ctx)) throw markClosed(ctx);
        // The click navigated and took the injected script with it.
        if (navigation) {
          const tab = await currentTab(ctx);
          return navigationOutcome(ctx, tab);
        }
      }
      await sleep(attempt === 0 ? timing.retryShortMs : timing.retryLongMs);
      await waitForTab(ctx);
    }
    throw new Error(
      `The page could not be read (${command})${lastError?.message ? `: ${aiApplySafeMessage(lastError.message)}` : ''}.`,
    );
  }

  function inspect(ctx) {
    return page(ctx, 'inspect', {
      afterSubmit: ctx.submitClicked,
      successBaseline: ctx.successBaseline,
      inApplication: ctx.inApplication,
    });
  }

  async function fillVault(ctx, scopeSelector) {
    let rules = [];
    try {
      rules = await getCustomFieldRules();
    } catch {
      rules = [];
    }
    const vault = {
      ...profileOf(ctx),
      aiApplyCoreOnly: true,
      aiApplyExpectedUrl: ctx.inspectedHref || '',
      customFieldRules: Array.isArray(rules) ? rules : [],
      scopeSelector: scopeSelector || '',
    };
    try {
      await assertInspectedPage(ctx, 'fill');
      const results = await api.scripting.executeScript({
        target: { tabId: ctx.tabId },
        func: fillFormFromVault,
        args: [vault],
      });
      const filled = Number(results?.[0]?.result || 0);
      if (filled < 0) {
        await handOff(
          ctx,
          'changed-page',
          'error',
          'The application page changed before AI Apply could fill it',
        );
      }
      return filled;
    } catch (error) {
      if (error instanceof AiApplyStop) throw error;
      if (await tabMissing(ctx)) throw markClosed(ctx);
      return 0;
    }
  }

  async function photoFile(ctx) {
    if (ctx.photoFile) return ctx.photoFile;
    const path = `/ai-apply/runs/${encodeURIComponent(ctx.runId)}/photo`;
    const settings = await getSettings();
    let response;
    try {
      response = await fetch(`${settings.apiBase}${AI_APPLY_API_PREFIX}${path}`, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          Accept: 'image/*',
          Authorization: `Bearer ${settings.connectionToken}`,
          'X-AI-Apply-Runner-Id': ctx.runnerId || (await runnerId()),
        },
        signal: AbortSignal.timeout(timing.resumeTimeoutMs),
      });
    } catch {
      throw new AiApplyHttpError('Photo download failed.', 0);
    }
    if (response.status === 409) {
      ctx.canceled = true;
      throw new AiApplyStop('canceled');
    }
    if (!response.ok)
      throw new AiApplyHttpError(
        `Photo download failed (HTTP ${response.status}).`,
        response.status,
      );
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > AI_APPLY_MAX_PHOTO_BYTES) {
      throw new AiApplyHttpError('The photo is empty or too large.', 413);
    }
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
    const settings = await getSettings();
    let response;
    try {
      response = await fetch(`${settings.apiBase}${AI_APPLY_API_PREFIX}${path}`, {
        method: 'GET',
        credentials: 'omit',
        headers: {
          Accept: '*/*',
          Authorization: `Bearer ${settings.connectionToken}`,
          'X-AI-Apply-Runner-Id': ctx.runnerId || (await runnerId()),
        },
        signal: AbortSignal.timeout(timing.resumeTimeoutMs),
      });
    } catch {
      throw new AiApplyHttpError('Résumé download failed.', 0);
    }
    if (response.status === 409) {
      ctx.canceled = true;
      throw new AiApplyStop('canceled');
    }
    if (!response.ok)
      throw new AiApplyHttpError(
        `Résumé download failed (HTTP ${response.status}).`,
        response.status,
      );
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > AI_APPLY_MAX_RESUME_BYTES) {
      throw new AiApplyHttpError('The résumé file is empty or too large.', 413);
    }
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

  // ------------------------------------------------------------ account
  function passwordAllowed(ctx, rawUrl) {
    const url = aiApplyHttpsUrl(rawUrl);
    if (!url || !ctx.allowedOrigins.has(url.origin)) return false;
    const siteKey = aiApplyText(ctx.packet.account?.siteKey, 300).toLowerCase();
    const separator = siteKey.indexOf(':');
    if (separator < 1) return false;
    const provider = siteKey.slice(0, separator);
    const [host, tenant] = siteKey.slice(separator + 1).split('/');
    if (!host || url.hostname.replace(/^www\./, '') !== host) return false;
    if (
      !tenant ||
      ![
        'greenhouse',
        'lever',
        'ashby',
        'smartrecruiters',
        'workable',
        'breezy',
        'jobvite',
      ].includes(provider)
    ) {
      return true;
    }
    let firstPath;
    try {
      firstPath = decodeURIComponent(url.pathname.split('/')[1] || '').toLowerCase();
    } catch {
      return false;
    }
    return (
      firstPath === tenant ||
      (provider === 'greenhouse' &&
        firstPath === 'embed' &&
        url.searchParams.get('for')?.toLowerCase() === tenant)
    );
  }

  async function reportAccount(ctx, status) {
    if (ctx.accountReported.has(status)) return;
    ctx.accountReported.add(status);
    const account = aiApplyIsRecord(ctx.packet.account) ? ctx.packet.account : {};
    const activePasswordRef =
      ctx.usingFallbackPassword && account.fallbackPasswordRef
        ? account.fallbackPasswordRef
        : account.passwordRef;
    const body = {
      siteKey: aiApplyText(account.siteKey, 200),
      siteLabel: aiApplyText(account.siteLabel, 200),
      loginUrl: ctx.authUrl || '',
      status,
      // Names the password that was typed (never the password itself), in case
      // the candidate regenerated the default since the claim.
      passwordRef: aiApplyText(activePasswordRef, 512),
      loginWith: ctx.loginWith === 'username' ? 'username' : 'email',
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { data } = await runRequest(ctx, '/account', { method: 'POST', body });
        if (aiApplyIsRecord(data?.account)) ctx.accountExists = data.account.status !== 'failed';
        return;
      } catch (error) {
        if (error instanceof AiApplyStop) throw error;
      }
    }
  }

  async function settleProgress(ctx, state) {
    if (ctx.accountCreatePending && state.kind !== 'signup') {
      ctx.accountCreatePending = false;
      ctx.accountCreated = true;
      await reportAccount(ctx, 'created');
    }
    if (ctx.verifyPending && state.kind !== 'verify-code' && state.kind !== 'verify-email') {
      ctx.verifyPending = false;
      ctx.verifiedThisRun = true;
      if (ctx.accountCreated) await reportAccount(ctx, 'verified');
    }
    if (ctx.signinPending && state.kind !== 'signin') {
      ctx.signinPending = false;
      if (!ctx.accountExists) await reportAccount(ctx, 'verified');
      ctx.accountExists = true;
    }
  }

  async function switchAuth(ctx, to) {
    await beginTransition(ctx);
    await sendEvent(
      ctx,
      to,
      to === 'signup' ? 'Opening the create-account form' : 'Opening the sign-in form',
    );
    const result = await page(ctx, 'switchAuth', { to }, { navigation: true });
    if (result.navigateTo) await navigate(ctx, result.navigateTo);
    else await waitForTab(ctx);
  }

  async function authenticate(ctx, state, mode) {
    const site = siteLabel(ctx);
    const tab = await currentTab(ctx);
    const currentUrl = aiApplyHttpsUrl(tab?.url);
    if (
      !currentUrl ||
      `${currentUrl.origin}${currentUrl.pathname}` !== state.url ||
      !passwordAllowed(ctx, tab.url)
    ) {
      await handOff(
        ctx,
        'account-site',
        mode,
        `The ${mode === 'signup' ? 'sign-up' : 'sign-in'} page is not on the job site`,
      );
    }
    const account = aiApplyIsRecord(ctx.packet.account) ? ctx.packet.account : {};
    if (!account.username || !account.password) {
      await handOff(ctx, 'account', mode, `No credentials for ${site}`);
    }
    // The login typed, decided before the click can navigate away. A sign-up
    // puts the username in a username field; a later sign-in to the account
    // just created this run uses that same login.
    const createdWithUsername =
      (ctx.accountCreated || ctx.accountCreatePending) && ctx.loginWith === 'username';
    const signinLogin =
      createdWithUsername && account.siteUsername
        ? String(account.siteUsername)
        : String(account.username);
    if (mode === 'signup') {
      ctx.loginWith = state.auth?.userField && account.siteUsername ? 'username' : 'email';
    } else {
      ctx.loginWith =
        account.siteUsername && signinLogin === String(account.siteUsername) ? 'username' : 'email';
    }
    await beginTransition(ctx);
    await sendEvent(
      ctx,
      mode,
      mode === 'signup' ? `Creating your ${site} account` : `Signing in to ${site}`,
    );
    const activePassword =
      ctx.usingFallbackPassword && account.fallbackPassword
        ? String(account.fallbackPassword)
        : String(account.password);
    const result = await page(
      ctx,
      'account',
      {
        mode,
        username: mode === 'signup' ? String(account.username) : signinLogin,
        email: String(account.email || account.username),
        siteUsername: String(account.siteUsername || ''),
        password: activePassword,
        siteKey: String(account.siteKey || ''),
        allowedOrigins: [...ctx.allowedOrigins],
        expectedUrl: tab.url,
        acceptConsents: ctx.acceptConsents,
        profile: { fullName: aiApplyText(profileOf(ctx).fullName, 120) },
      },
      { navigation: true },
    );
    if (result.navigated) {
      await waitForTab(ctx);
      return true;
    }
    if (result.reason === 'consent') {
      await handOff(
        ctx,
        'consent',
        mode,
        `Needs you to accept "${aiApplyText(result.consent, 80)}"`,
      );
    }
    if (result.reason === 'attestation') {
      await handOff(
        ctx,
        'attestation',
        mode,
        `Needs your confirmation for "${aiApplyText(result.consent, 80)}"`,
      );
    }
    if (result.reason === 'origin') {
      await handOff(ctx, 'account-site', mode, 'The sign-in form is not on the job site');
    }
    if (!result.ok && result.reason !== 'mode-mismatch') {
      await handOff(
        ctx,
        'account',
        mode,
        `Could not complete the ${site} ${mode === 'signup' ? 'sign-up' : 'sign-in'} form`,
      );
    }
    return result.ok === true;
  }

  async function handleSignup(ctx, state) {
    ctx.authUrl = state.url;
    if (
      (ctx.accountExists || ctx.accountCreated) &&
      state.authSwitch?.signin &&
      !ctx.switchedToSignin
    ) {
      ctx.switchedToSignin = true;
      await switchAuth(ctx, 'signin');
      return;
    }
    if (ctx.signupAttempts >= 1) {
      const account = aiApplyIsRecord(ctx.packet.account) ? ctx.packet.account : {};
      const errText = Array.isArray(state.errors)
        ? state.errors.join(' ')
        : String(state.error || '');
      const passwordPolicyRejected =
        /password|character|symbol|uppercase|lowercase|digit|number|special|length/i.test(errText);
      if (
        !ctx.usingFallbackPassword &&
        account.fallbackPassword &&
        account.fallbackPasswordRef &&
        (passwordPolicyRejected || !state.authSwitch?.signin)
      ) {
        ctx.usingFallbackPassword = true;
        ctx.accountCreatePending = false;
        ctx.signupAttempts += 1;
        await sendEvent(
          ctx,
          'signup',
          `${siteLabel(ctx)} rejected the shared password policy — retrying with a site-specific password`,
        );
        if (await authenticate(ctx, state, 'signup')) ctx.accountCreatePending = true;
        return;
      }
      // Back on the sign-up form: usually "an account already exists".
      if (state.authSwitch?.signin && !ctx.triedSigninFallback) {
        ctx.triedSigninFallback = true;
        ctx.accountCreatePending = false;
        await switchAuth(ctx, 'signin');
        return;
      }
      await reportAccount(ctx, 'failed');
      await handOff(ctx, 'account', 'signup', `${siteLabel(ctx)} did not accept the new account`);
    }
    ctx.signupAttempts += 1;
    if (await authenticate(ctx, state, 'signup')) ctx.accountCreatePending = true;
  }

  async function handleSignin(ctx, state) {
    ctx.authUrl = state.url;
    if (
      !ctx.accountExists &&
      !ctx.accountCreated &&
      !ctx.triedSigninFallback &&
      !ctx.switchedToSignup &&
      state.authSwitch?.signup
    ) {
      ctx.switchedToSignup = true;
      await switchAuth(ctx, 'signup');
      return;
    }
    if (state.verifyEmail && ctx.accountCreated && !ctx.verifiedThisRun && !ctx.verifyAttempted) {
      await handleVerification(ctx, { ...state, kind: 'verify-email' });
      return;
    }
    if (ctx.signinAttempts >= 2) {
      await reportAccount(ctx, 'failed');
      await handOff(ctx, 'account', 'signin', `Could not sign in to ${siteLabel(ctx)}`);
    }
    ctx.signinAttempts += 1;
    if (await authenticate(ctx, state, 'signin')) ctx.signinPending = true;
  }

  async function handleAuthChoice(ctx, state) {
    const to = ctx.accountExists || ctx.accountCreated ? 'signin' : 'signup';
    ctx.authChoices += 1;
    if (!state.authSwitch?.[to] || ctx.authChoices > 3) {
      await handleUnknown(ctx, state);
      return;
    }
    await switchAuth(ctx, to);
  }

  // ------------------------------------------------------------ verification
  async function handleVerification(ctx, state) {
    ctx.verifyAttempted = true;
    if (ctx.codeAttempts >= 2 || ctx.verificationRounds >= 3) {
      await handOff(ctx, 'verification', 'verify', 'The verification code was not accepted');
    }
    ctx.verificationRounds += 1;
    const since = new Date(
      ctx.lastCodeReceivedAt
        ? ctx.lastCodeReceivedAt + 1
        : ctx.lastActionAt - timing.verificationSkewMs,
    ).toISOString();
    await sendEvent(ctx, 'verify', 'Waiting for the verification email');
    const deadline = now() + timing.verificationTimeoutMs;
    let found = null;
    while (now() < deadline) {
      await checkpoint(ctx);
      const { data } = await runRequest(ctx, `/verification?since=${encodeURIComponent(since)}`);
      if (data?.found === true) {
        // The server allows for clock skew, so it can hand back the email
        // already used; wait for a newer one.
        const receivedAt = Date.parse(String(data.receivedAt || ''));
        const seenKey = [
          data.id || '',
          String(data.code || '').trim(),
          String(data.link || '').trim(),
        ].join('|');
        const alreadySeen =
          (ctx.seenVerifications?.has(seenKey) &&
            (!Number.isFinite(receivedAt) || receivedAt <= (ctx.lastCodeReceivedAt || 0))) ||
          (ctx.lastCodeReceivedAt &&
            (!Number.isFinite(receivedAt) || receivedAt <= ctx.lastCodeReceivedAt));
        if (!alreadySeen) {
          found = data;
          ctx.seenVerifications?.add(seenKey);
          break;
        }
      }
      await sleep(timing.verificationPollMs);
    }
    if (!found)
      await handOff(ctx, 'verification', 'verify', 'No verification email arrived in time');
    const receivedAt = Date.parse(String(found.receivedAt || ''));
    if (Number.isFinite(receivedAt)) ctx.lastCodeReceivedAt = receivedAt;
    const code =
      typeof found.code === 'string' || typeof found.code === 'number'
        ? String(found.code).trim()
        : '';
    const link = aiApplyHttpsUrl(found.link);
    if (state.kind === 'verify-code' && code) {
      await beginTransition(ctx);
      const result = await page(ctx, 'code', { code }, { navigation: true });
      if (!result.navigated && !result.ok) {
        await handOff(ctx, 'verification', 'verify', 'Could not enter the verification code');
      }
      ctx.codeAttempts += 1;
      ctx.verifyPending = true;
      await sendEvent(ctx, 'verify', 'Entered the emailed verification code');
      if (result.navigated) await waitForTab(ctx, result.previousHref || '');
      return;
    }
    if (link) {
      await beginTransition(ctx);
      ctx.allowedOrigins.add(link.origin);
      ctx.linkOpened = true;
      ctx.verifyPending = true;
      // Dual Auto-Resolver: on active multi-step verification pages, resolve confirmation
      // links in a background tab so in-progress form inputs are not cleared or lost.
      if (state.kind === 'verify-code' && api.tabs?.create) {
        let bgTabId = 0;
        try {
          const bgTab = await api.tabs.create({ url: link.href, active: false });
          bgTabId = bgTab?.id || 0;
          if (bgTabId) {
            const settleUntil = now() + 4000;
            while (now() < settleUntil) {
              assertLive(ctx);
              const tabInfo = await api.tabs.get(bgTabId).catch(() => null);
              if (!tabInfo) break;
              if (tabInfo.status === 'complete' && tabInfo.url && tabInfo.url !== 'about:blank') {
                await sleep(Math.min(timing.retryShortMs, 300));
                break;
              }
              await sleep(Math.min(timing.tabPollMs, 250));
            }
            await api.tabs.remove(bgTabId).catch(() => {});
          }
          await sendEvent(ctx, 'verify', 'Auto-resolved email verification link in background');
          return;
        } catch (error) {
          if (bgTabId) await api.tabs.remove(bgTabId).catch(() => {});
          if (error instanceof AiApplyStop) throw error;
          // Fall back to direct navigation if background tab resolution fails.
        }
      }
      ctx.returnUrl = ctx.lastApplicationUrl || ctx.applyUrl;
      await sendEvent(ctx, 'verify', 'Opened the emailed verification link');
      await navigate(ctx, link.href);
      return;
    }
    await handOff(ctx, 'verification', 'verify', 'The verification email needs you');
  }

  // ------------------------------------------------------------ application form
  async function uploadDocuments(ctx, scope) {
    const files = Array.isArray(scope.files) ? scope.files : [];
    const resumeInput = files.find((file) => file.role === 'resume' && file.empty);
    const coverInput = files.find((file) => file.role === 'cover' && file.empty);
    const photoInput = files.find((file) => file.role === 'photo' && file.empty);
    const coverText = coverLetterOf(ctx);
    const uploads = [];
    if (photoInput && ctx.packet.photo?.available === true) {
      try {
        uploads.push(await photoFile(ctx));
      } catch (error) {
        if (error instanceof AiApplyStop) throw error;
        // A required photo left empty is reported by the form check as a field for the user.
      }
    }
    if (resumeInput && ctx.packet.resume?.available === true) {
      try {
        uploads.push(await resumeFile(ctx));
      } catch (error) {
        if (error instanceof AiApplyStop) throw error;
        if (resumeInput.required) {
          await handOff(
            ctx,
            `unknown-field:${aiApplyText(resumeInput.label, 80)}`,
            'upload',
            'Could not download your résumé',
          );
        }
      }
    }
    if (coverInput && coverText) {
      uploads.push({
        role: 'cover',
        name: 'Cover_Letter.txt',
        type: 'text/plain',
        base64: aiApplyBase64(new TextEncoder().encode(coverText)),
      });
    }
    if (!uploads.length) return;
    const result = await page(ctx, 'attach', { files: uploads });
    const attached = Array.isArray(result.attached) ? result.attached : [];
    if (!attached.length) return;
    const names = { resume: 'résumé', cover: 'cover letter', photo: 'photo' };
    const listed = ['resume', 'cover', 'photo']
      .filter((role) => attached.includes(role))
      .map((role) => names[role]);
    const detail = `Attached your ${
      listed.length > 1 ? `${listed.slice(0, -1).join(', ')} and ${listed.at(-1)}` : listed[0]
    }`;
    await sendEvent(ctx, 'upload', detail);
  }

  async function answerQuestions(ctx, questions, overwrite) {
    const list = (Array.isArray(questions) ? questions : []).filter((question) => question?.key);
    if (!list.length) return;
    const cacheKey = ({ key, label, type, options, required, eeo }) =>
      JSON.stringify([
        ctx.inspectedHref,
        key,
        label,
        type,
        options || [],
        Boolean(required),
        Boolean(eeo),
      ]);
    const missing = list.filter(
      (question) => overwrite || !ctx.answerCache.has(cacheKey(question)),
    );
    const { data } = missing.length
      ? await runRequest(ctx, '/answers', {
          method: 'POST',
          body: {
            questions: missing.map(({ key, label, type, options, required }) => ({
              key,
              label,
              type,
              options: Array.isArray(options) ? options : [],
              required: Boolean(required),
            })),
          },
        })
      : { data: { answers: [] } };
    const byKey = new Map(
      (Array.isArray(data?.answers) ? data.answers : [])
        .filter((answer) => aiApplyIsRecord(answer))
        .map((answer) => [String(answer.key), answer]),
    );
    for (const question of list) {
      const key = cacheKey(question);
      if (byKey.has(question.key)) {
        const answer = byKey.get(question.key);
        if (answer.source !== 'none' && answer.answer !== '') ctx.answerCache.set(key, answer);
        else ctx.answerCache.delete(key);
      } else if (!overwrite && ctx.answerCache.has(key)) {
        byKey.set(question.key, { ...ctx.answerCache.get(key), key: question.key });
      }
    }
    const usable = [];
    const unresolved = [];
    for (const question of list) {
      const answer = byKey.get(question.key);
      const text =
        typeof answer?.answer === 'string' ||
        typeof answer?.answer === 'number' ||
        typeof answer?.answer === 'boolean'
          ? String(answer.answer).trim()
          : '';
      const source = String(answer?.source || 'none');
      const provider =
        source === 'ai' && typeof answer?.provider === 'string' ? answer.provider : '';
      // EEO / demographic questions accept only the user's own saved values.
      const allowed =
        source !== 'none' && (!question.eeo || source === 'profile' || source === 'library');
      if (text && allowed) usable.push({ key: question.key, answer: text, source, provider });
      else if (question.required) unresolved.push(question);
    }
    let unmatched = [];
    if (usable.length) {
      const result = await page(ctx, 'answer', {
        answers: usable.map(({ key, answer }) => ({ key, answer })),
        overwrite,
      });
      unmatched = Array.isArray(result.unmatched) ? result.unmatched : [];
    }
    const failedKeys = new Set(unmatched.map((item) => item.key));
    const matched = usable.filter((item) => !failedKeys.has(item.key));
    const sources = [];
    for (const [source, label] of [
      ['profile', 'profile'],
      ['library', 'saved'],
    ]) {
      const count = matched.filter((item) => item.source === source).length;
      if (count) sources.push(`${count} ${label}`);
    }
    const aiProviders = new Map();
    const providerIds = new Set();
    for (const item of matched) {
      if (item.source !== 'ai') continue;
      const known = Object.hasOwn(AI_APPLY_PROVIDER_LABELS, item.provider);
      const label = known ? AI_APPLY_PROVIDER_LABELS[item.provider] : '';
      if (known) providerIds.add(item.provider);
      aiProviders.set(label, (aiProviders.get(label) || 0) + 1);
    }
    for (const [label, count] of aiProviders) {
      sources.push(`${count} AI${label ? ` via ${label}` : ''}`);
    }
    const templates = matched.filter((item) => item.source === 'template').length;
    if (templates) sources.push(`${templates} template`);
    await sendEvent(
      ctx,
      'answers',
      `Answered ${matched.length} of ${list.length} question${list.length === 1 ? '' : 's'}${sources.length ? ` · ${sources.join(' · ')}` : ''}`,
      [...providerIds],
    );
    const blocker =
      unresolved[0] || list.find((question) => question.required && failedKeys.has(question.key));
    if (blocker) {
      const label = aiApplyText(blocker.label, 80) || 'field';
      await handOff(ctx, `unknown-field:${label}`, 'answers', `Needs your answer for "${label}"`);
    }
  }

  async function waitForProgress(ctx, fingerprint, label) {
    const until = now() + timing.progressWaitMs;
    while (now() < until) {
      await checkpoint(ctx);
      await sleep(timing.progressPollMs);
      const next = await inspect(ctx);
      if (next.kind !== 'form' || next.fingerprint !== fingerprint) return;
    }
    // Never click Submit twice: a slow page is handed to the user instead.
    await handOff(
      ctx,
      'stuck',
      'error',
      `Nothing changed after clicking "${aiApplyText(label, 60)}"`,
    );
  }

  async function advance(ctx, state) {
    const plan = await page(ctx, 'advance', { dryRun: true });
    if (!plan.kind) {
      await handOff(ctx, 'no-submit-button', 'error', 'Could not find a Next or Submit button');
    }
    if (plan.disabled) {
      const errors = await page(ctx, 'errors');
      const label = aiApplyText(errors.questions?.[0]?.label, 80);
      await handOff(
        ctx,
        label ? `unknown-field:${label}` : 'stuck',
        'error',
        `"${aiApplyText(plan.label, 60)}" is disabled`,
      );
    }
    const submit = plan.kind === 'submit';
    await beginTransition(ctx);
    await sendEvent(
      ctx,
      submit ? 'submit' : 'next',
      submit ? 'Submitting the application' : `Clicked "${aiApplyText(plan.label, 60)}"`,
      [],
      submit,
    );
    if (submit) ctx.submitClicked = true;
    const result = await page(ctx, 'advance', {}, { navigation: true });
    if (result.uncertain) {
      await handOff(
        ctx,
        submit ? 'uncertain-submit' : 'stuck',
        'error',
        submit
          ? 'Check the employer site before retrying; Submit may have gone through'
          : 'The page did not confirm the next step',
      );
    }
    if (result.navigated) {
      await waitForTab(ctx, result.previousHref || '');
      return;
    }
    if (submit && Array.isArray(result.baseline)) ctx.successBaseline = result.baseline;
    if (result.changed) return;
    if (result.captcha)
      await handOff(ctx, 'captcha', 'captcha', 'A CAPTCHA appeared after clicking Submit');
    const errors = Array.isArray(result.errors) ? result.errors : [];
    if (errors.length) {
      if (!ctx.fixed.has(state.fingerprint)) {
        ctx.fixed.add(state.fingerprint);
        await sendEvent(
          ctx,
          'error',
          `The form flagged ${errors.length} field${errors.length === 1 ? '' : 's'}; fixing`,
        );
        await answerQuestions(ctx, errors, true);
        return;
      }
      const label = aiApplyText(errors[0].label, 80) || 'form';
      await handOff(ctx, `unknown-field:${label}`, 'error', `The form still rejects "${label}"`);
    }
    await waitForProgress(ctx, result.fingerprint || state.fingerprint, plan.label);
  }

  async function handleForm(ctx, state) {
    ctx.inApplication = true;
    const tab = await currentTab(ctx);
    if (tab?.url) ctx.lastApplicationUrl = tab.url;
    const scope = state.reviewOnly ? { ok: false, files: [], fields: 0 } : await page(ctx, 'scope');
    let completion = null;
    if (scope.ok && scope.fields > 0) {
      if (!ctx.filled.has(state.fingerprint)) {
        ctx.filled.add(state.fingerprint);
        await sendEvent(ctx, 'fill', 'Filling the application form');
      }
      await uploadDocuments(ctx, scope);
      await fillVault(ctx, scope.scopeSelector);
      completion = await page(ctx, 'complete', {
        profile: profileOf(ctx),
        coverLetter: coverLetterOf(ctx),
        acceptConsents: ctx.acceptConsents,
      });
      if (completion.signatureBlocked?.length) {
        await handOff(
          ctx,
          'signature',
          'fill',
          `Needs your signature for "${aiApplyText(completion.signatureBlocked[0], 80)}"`,
        );
      }
      if (completion.attestationBlocked?.length) {
        await handOff(
          ctx,
          'attestation',
          'fill',
          `Needs your confirmation for "${aiApplyText(completion.attestationBlocked[0], 80)}"`,
        );
      }
      if (completion.consentBlocked?.length) {
        await handOff(
          ctx,
          'consent',
          'fill',
          `Needs you to accept "${aiApplyText(completion.consentBlocked[0], 80)}"`,
        );
      }
      if (completion.fileBlockers?.length) {
        const label = aiApplyText(completion.fileBlockers[0], 80);
        await handOff(ctx, `unknown-field:${label}`, 'upload', `Needs a file for "${label}"`);
      }
      await answerQuestions(ctx, completion.questions, false);
    }
    if (scope.captcha || completion?.captcha || state.captcha?.blocking) {
      await handOff(ctx, 'captcha', 'captcha', 'A CAPTCHA is blocking the application');
    }
    await advance(ctx, state);
  }

  // ------------------------------------------------------------ other states
  async function handleJob(ctx, state) {
    if (ctx.applyClicks >= 4)
      await finishFailed(ctx, 'no-form', 'Could not reach the application form');
    await beginTransition(ctx);
    await sendEvent(
      ctx,
      'apply-button',
      `Clicked "${aiApplyText(state.apply?.label, 60) || 'Apply'}"`,
    );
    ctx.applyClicks += 1;
    const result = await page(ctx, 'clickApply', {}, { navigation: true });
    const target = aiApplyHttpsUrl(result.navigateTo);
    if (target) {
      ctx.allowedOrigins.add(target.origin);
      await navigate(ctx, target.href);
    } else await waitForTab(ctx);
  }

  async function handleEmbedded(ctx, state) {
    const target = aiApplyHttpsUrl(state.embeddedUrl);
    if (!target || ctx.embedded.has(target.href)) {
      await handleUnknown(ctx, state);
      return;
    }
    ctx.embedded.add(target.href);
    ctx.allowedOrigins.add(target.origin);
    await beginTransition(ctx);
    await sendEvent(ctx, 'open', 'Opened the embedded application form');
    await navigate(ctx, target.href);
  }

  async function handleUnknown(ctx, state) {
    if (ctx.linkOpened && ctx.returnUrl && !ctx.returnedAfterVerify) {
      ctx.returnedAfterVerify = true;
      await beginTransition(ctx);
      await sendEvent(ctx, 'open', 'Returning to the application');
      await navigate(ctx, ctx.returnUrl);
      return;
    }
    ctx.unknownCount += 1;
    if (ctx.unknownCount >= 3) {
      if (state.captcha?.blocking)
        await handOff(ctx, 'captcha', 'captcha', 'A CAPTCHA is blocking the page');
      await finishFailed(ctx, 'no-form', 'Could not find an application form');
    }
    await sleep(timing.unknownRetryMs);
  }

  async function machine(ctx) {
    for (;;) {
      await checkpoint(ctx);
      await waitForTab(ctx);
      const state = await inspect(ctx);
      await settleProgress(ctx, state);
      if (state.kind !== 'unknown') ctx.unknownCount = 0;
      switch (state.kind) {
        case 'confirmation':
          await finishSubmitted(ctx, state.confirmation, {
            url: state.url || '',
            snippet: state.confirmation || state.title || '',
          });
          break;
        case 'captcha':
          await handOff(ctx, 'captcha', 'captcha', 'A CAPTCHA needs you');
          break;
        case 'rate-limited':
          await finishFailed(
            ctx,
            'rate-limited',
            'The employer site is limiting requests; trying later',
          );
          break;
        case 'blocked':
          await finishFailed(ctx, 'blocked', 'The employer site blocked the request; trying later');
          break;
        case 'verify-code':
          await handleVerification(ctx, state);
          break;
        case 'verify-email':
          if (ctx.verifiedThisRun && ctx.linkOpened) await handleUnknown(ctx, state);
          else await handleVerification(ctx, state);
          break;
        case 'signup':
          await handleSignup(ctx, state);
          break;
        case 'signin':
          await handleSignin(ctx, state);
          break;
        case 'auth-choice':
          await handleAuthChoice(ctx, state);
          break;
        case 'form':
          await handleForm(ctx, state);
          break;
        case 'embedded':
          await handleEmbedded(ctx, state);
          break;
        case 'job':
          await handleJob(ctx, state);
          break;
        default:
          await handleUnknown(ctx, state);
      }
    }
  }

  async function conclude(ctx, error) {
    const kind = error instanceof AiApplyStop ? error.kind : 'error';
    if (kind === 'handoff' || kind === 'finished') return;
    try {
      if (kind === 'canceled') {
        await closeTab(ctx);
        await writeState({
          last: {
            runId: ctx.runId,
            title: jobTitle(ctx),
            company: jobCompany(ctx),
            outcome: 'canceled',
            reason: '',
            at: new Date(now()).toISOString(),
          },
        });
        return;
      }
      if (kind === 'closed') {
        await finish(ctx, 'failed', 'closed', '');
        return;
      }
      if (kind === 'stopped') {
        await sendEvent(ctx, 'error', 'AI Apply was turned off in the extension');
        await finish(ctx, 'needs_user', 'stopped', '');
        return;
      }
      if (kind === 'timeout') {
        await sendEvent(ctx, 'error', 'Stopped at the 8-minute limit');
        await finish(ctx, 'failed', 'timeout', '');
        await closeTab(ctx);
        return;
      }
      await sendEvent(ctx, 'error', aiApplySafeMessage(error?.message) || 'Unexpected error');
      await finish(ctx, 'failed', 'error', '');
      await closeTab(ctx);
    } catch (inner) {
      if (inner instanceof AiApplyStop && inner.kind === 'canceled') await closeTab(ctx);
    }
  }

  async function runClaimed(run, packet) {
    const job = aiApplyIsRecord(packet.job) ? packet.job : {};
    const applyUrl = aiApplyHttpsUrl(run.applyUrl) || aiApplyHttpsUrl(job.applyUrl);
    const policy = aiApplyIsRecord(packet.policy) ? packet.policy : {};
    const account = aiApplyIsRecord(packet.account) ? packet.account : {};
    const ctx = {
      runId: String(run.id),
      runnerId: await runnerId(),
      run,
      packet,
      applyUrl: applyUrl?.href || '',
      tabId: 0,
      windowId: 0,
      startedAt: now(),
      deadline: now() + timing.runTimeoutMs,
      pages: 0,
      maxPages: aiApplyClampInt(policy.maxPages, 1, 50, 12),
      acceptConsents: policy.acceptRequiredConsents === true,
      allowedOrigins: new Set(
        [aiApplyHttpsUrl(run.applyUrl), aiApplyHttpsUrl(job.applyUrl)]
          .filter(Boolean)
          .map((url) => url.origin),
      ),
      inspectedHref: '',
      accountExists: account.exists === true,
      accountCreated: false,
      accountCreatePending: false,
      accountReported: new Set(),
      signupAttempts: 0,
      signinAttempts: 0,
      authChoices: 0,
      codeAttempts: 0,
      verificationRounds: 0,
      lastActionAt: now(),
      lastEventAt: now(),
      lastStep: 'open',
      stepText: 'Opening the apply page',
      applyClicks: 0,
      unknownCount: 0,
      inApplication: false,
      submitClicked: false,
      successBaseline: [],
      filled: new Set(),
      answerCache: new Map(),
      fixed: new Set(),
      embedded: new Set(),
      seenVerifications: new Set(),
      finished: false,
    };
    current = ctx;
    const heartbeatTimer = setInterval(() => {
      heartbeat(ctx).catch(() => {});
    }, timing.heartbeatCheckMs);
    try {
      await setRunBadge(ctx, true);
      await persistActive(ctx);
      if (!applyUrl) {
        await finish(ctx, 'failed', 'invalid-url', '');
        return;
      }
      const tab = await api.tabs.create({ url: applyUrl.href, active: false });
      ctx.tabId = tab?.id || 0;
      ctx.windowId = tab?.windowId || 0;
      await persistActive(ctx);
      const ats = aiApplyText(run.atsProvider, 40);
      await sendEvent(ctx, 'open', `Opened the ${ats ? `${ats} ` : ''}apply page`);
      await machine(ctx);
    } catch (error) {
      await conclude(ctx, error);
    } finally {
      clearInterval(heartbeatTimer);
      current = null;
      await writeState({ active: null }).catch(() => {});
      await setRunBadge(ctx, false);
    }
  }

  // ------------------------------------------------------------ queue
  async function recoverInterrupted() {
    const state = await readState();
    if (state.pendingFinish?.runId && aiApplyIsRecord(state.pendingFinish.body)) {
      if (!(await postFinish(state.pendingFinish.runId, state.pendingFinish.body))) return false;
      if (state.active?.runId === state.pendingFinish.runId) {
        await writeState({ active: null });
        return true;
      }
    }
    if (!current && aiApplyIsRecord(state.active) && state.active.runId) {
      // The service worker restarted mid-run; the tab's page state is gone with it.
      await writeState({ active: null });
      if (state.active.tabId) await api.tabs.remove(state.active.tabId).catch(() => {});
      return postFinish(String(state.active.runId), {
        outcome: 'failed',
        reason: 'interrupted',
        confirmation: '',
      });
    }
    return true;
  }

  async function claim() {
    const id = await runnerId();
    const result = await request('/ai-apply/claim', {
      method: 'POST',
      body: { runnerId: id },
      allow: [402],
    });
    if (result.status === 204) return null;
    if (result.status === 402) {
      const errMsg = String(result.data?.error || '');
      const proRequired = /upgrade required|not included in your plan/i.test(errMsg);
      await writeState({
        pausedUntil: now() + timing.creditPauseMs,
        pauseReason: proRequired ? 'pro' : 'credits',
      });
      return null;
    }
    const hold = result.data?.hold;
    if (aiApplyIsRecord(hold)) {
      // Server-side pacing: the candidate's limits or the employer's rate.
      const seconds = Math.min(
        timing.pacingPauseMaxMs / 1000,
        Math.max(timing.pacingPauseMinMs / 1000, Number(hold.retryAfterSeconds) || 0),
      );
      await writeState({
        pausedUntil: now() + seconds * 1000,
        pauseReason: 'pacing',
        pauseHold: aiApplyText(hold.reason, 40),
      });
      return null;
    }
    const run = result.data?.run;
    const packet = result.data?.packet;
    if (!aiApplyIsRecord(run) || !AI_APPLY_RUN_ID.test(String(run.id || ''))) return null;
    if (!aiApplyIsRecord(packet)) {
      await postFinish(String(run.id), {
        outcome: 'failed',
        reason: 'invalid-packet',
        confirmation: '',
      });
      return null;
    }
    return { run, packet };
  }

  async function drain() {
    if (!(await recoverInterrupted())) return;
    for (let index = 0; index < timing.maxRunsPerTick; index += 1) {
      const state = await readState();
      if (state.pendingFinish) return;
      if (state.enabled !== true || current) return;
      if (Number(state.pausedUntil) > now()) return;
      const settings = await getSettings();
      if (!settings?.connectionToken) return;
      if (!(await hasPermission())) return;
      const status = await fetchStatus();
      if (status.entitled === false) {
        await writeState({
          enabled: false,
          pausedUntil: now() + timing.creditPauseMs,
          pauseReason: 'pro',
        });
        return;
      }
      if (!status.enabled || status.queued <= 0) return;
      const claimed = await claim();
      if (!claimed) return;
      await runClaimed(claimed.run, claimed.packet);
    }
  }

  function tick() {
    if (tickPromise) return tickPromise;
    tickPromise = drain().finally(() => {
      tickPromise = null;
    });
    return tickPromise;
  }

  async function getState({ refresh = false } = {}) {
    const [state, settings, permission] = await Promise.all([
      readState(),
      getSettings(),
      hasPermission(),
    ]);
    let status = aiApplyIsRecord(state.lastStatus) ? state.lastStatus : null;
    let error = '';
    if (refresh && settings?.connectionToken) {
      try {
        status = await fetchStatus();
      } catch (failure) {
        error = aiApplyText(failure?.message, 160);
      }
    }
    const latestSettings = await getSettings();
    if (
      latestSettings?.apiBase !== settings?.apiBase ||
      latestSettings?.connectionToken !== settings?.connectionToken
    ) {
      return getState();
    }
    const pausedUntil = Number(state.pausedUntil) > now() ? Number(state.pausedUntil) : 0;
    return {
      enabled: state.enabled === true,
      permission,
      connected: Boolean(settings?.connectionToken),
      status,
      active: current ? publicActive(current) : null,
      last: aiApplyIsRecord(state.last) ? state.last : null,
      recentEvents: Array.isArray(state.recentEvents) ? state.recentEvents : [],
      pausedUntil,
      pauseReason: pausedUntil ? aiApplyText(state.pauseReason, 20) : '',
      pauseHold: pausedUntil ? aiApplyText(state.pauseHold, 40) : '',
      appUrl: `${settings?.appBase || 'https://linearbits.com/jobs'}/apply/ai`,
      ...(error ? { error } : {}),
    };
  }

  async function runNow() {
    const state = await readState();
    if (!state.enabled) {
      await setEnabled(true);
    } else if (Number(state.pausedUntil) > 0) {
      await writeState({ pausedUntil: 0 });
    }
    tick().catch(() => {});
    return getState({ refresh: true });
  }

  async function setEnabled(enabled, { runImmediately = true } = {}) {
    if (enabled) {
      if (!(await hasPermission())) {
        throw new Error('Allow access to HTTPS sites so AI Apply can open employer apply pages.');
      }
      const settings = await getSettings();
      if (!settings?.connectionToken)
        throw new Error('Connect the extension with a token from Linear Job first.');
      const status = await fetchStatus().catch(() => null);
      if (status?.entitled === false) {
        await writeState({ enabled: false, pauseReason: 'pro' });
        throw new Error('AI Apply is a Pro feature. Upgrade to Pro in LinearBits to turn it on.');
      }
      await runnerId();
      await writeState({ enabled: true });
      api.alarms?.create?.(AI_APPLY_ALARM, { periodInMinutes: 1 });
      if (runImmediately) tick().catch(() => {});
    } else {
      await writeState({ enabled: false });
      try {
        await api.alarms?.clear?.(AI_APPLY_ALARM);
      } catch {
        // No alarm to clear.
      }
      if (current) current.stopRequested = true;
    }
    return getState();
  }

  async function resume() {
    const state = await readState();
    if (state.enabled === true) {
      api.alarms?.create?.(AI_APPLY_ALARM, { periodInMinutes: 1 });
      void tick().catch(() => {});
    }
  }

  function handleTabRemoved(tabId) {
    if (current && current.tabId === tabId && !current.closingSelf && !current.finished) {
      current.closedByUser = true;
    }
  }

  function handleTabCreated(tab) {
    // An apply button that opens a new tab or window: follow it and drop the old tab.
    if (!current || current.finished || !tab?.id || tab.openerTabId !== current.tabId) return;
    const previous = current.tabId;
    current.tabId = tab.id;
    if (tab.windowId) current.windowId = tab.windowId;
    // Recovery after a worker restart closes the persisted tab: make it this one.
    void persistActive(current);
    api.tabs.remove(previous).catch?.(() => {});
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

  async function focusRunTab(runId) {
    const cleanId = String(runId || '').trim();
    if (!cleanId) return false;
    if (current && current.runId === cleanId && current.tabId) {
      if (await focusTabTarget({ tabId: current.tabId, windowId: current.windowId || 0 })) {
        return true;
      }
    }
    const state = await readState();
    const target = aiApplyIsRecord(state.needsUser)
      ? state.needsUser[`${AI_APPLY_NOTIFICATION_PREFIX}${cleanId}`]
      : null;
    return focusTabTarget(target);
  }

  async function handleNotificationClicked(id) {
    if (!String(id || '').startsWith(AI_APPLY_NOTIFICATION_PREFIX)) return false;
    const state = await readState();
    const target = aiApplyIsRecord(state.needsUser) ? state.needsUser[id] : null;
    await focusTabTarget(target);
    try {
      await api.notifications?.clear?.(id);
    } catch {
      // Ignore.
    }
    return true;
  }

  async function snapshotRun(runId) {
    const cleanId = String(runId || '').trim();
    if (!cleanId || !api.scripting?.executeScript) return null;
    let tabId = 0;
    if (current && current.runId === cleanId && current.tabId) {
      tabId = current.tabId;
    } else {
      const state = await readState();
      const target = aiApplyIsRecord(state.needsUser)
        ? state.needsUser[`${AI_APPLY_NOTIFICATION_PREFIX}${cleanId}`]
        : null;
      tabId = target?.tabId || 0;
    }
    if (!tabId) return null;
    try {
      const tab = await api.tabs.get(tabId);
      if (!aiApplyHttpsUrl(tab?.url)) return null;
      const results = await api.scripting.executeScript({
        target: { tabId },
        func: aiApplyPageAction,
        args: ['snapshot', { settleIdleMs: 150, settleMaxMs: 500 }],
      });
      const snap = results?.[0]?.result;
      return aiApplyIsRecord(snap) ? snap : null;
    } catch {
      return null;
    }
  }

  return {
    tick,
    isBusy: () => Boolean(tickPromise || current),
    runNow,
    getState,
    setEnabled,
    resume,
    focusRunTab,
    snapshotRun,
    handleTabRemoved,
    handleTabCreated,
    handleNotificationClicked,
    isRunnerTab: (tabId) => Boolean(current && current.tabId === tabId),
  };
}
