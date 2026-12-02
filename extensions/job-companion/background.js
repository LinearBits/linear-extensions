import { fillFormFromVault, undoLastAutofill } from './fill.js';
import {
  canonicalizeJobUrl,
  detectAts,
  extractJobPage,
  extractFeedJobCards,
  fingerprintJob,
} from './extract.js';
import { AI_APPLY_ALARM, AI_APPLY_STATE_KEY, createAiApplyRunner } from './ai-apply.js';
import { buildLearnPrepPlan } from './learn-prep.js';
import './companion-kit.js';

const extensionApi = globalThis.browser || globalThis.chrome;
const companionKit = globalThis.LinearJobKit;
const configuredWorkspaceUrl = extensionApi.runtime?.getManifest?.()?.homepage_url;
const configuredWorkspaceOrigin = configuredWorkspaceUrl
  ? new URL(configuredWorkspaceUrl).origin
  : '';
const defaultWorkspaceOrigin = configuredWorkspaceOrigin || 'https://linearbits.com';
const API_PREFIX = '/api/extension/v1';
const SETTINGS_KEY = 'linearJobSettings';
const OUTBOX_KEY = 'linearJobOutbox';
const OUTBOX_LOCK_KEY = 'linearJobOutboxLock';
const DEAD_LETTER_KEY = 'linearJobDeadLetters';
const STATUS_KEY = 'linearJobStatusCache';
const PENDING_KEY = 'linearJobPendingSubmissions';
const SYNC_KEY = 'linearJobLastSync';
const BOOTSTRAP_CACHE_KEY = 'linearJobBootstrapCache';
const SNAPSHOTS_KEY = 'linearJobSnapshotsV1';
const OVERLAY_PREFS_KEY = 'linearJobOverlayPrefsV1';
const ACTIVITY_KEY = 'linearJobActivityV1';
const MAX_ACTIVITY_ENTRIES = 500;
const ACTIVITY_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const ACTIVITY_STATUSES = new Set(['saved', 'applied', 'interviewing', 'offer']);
const ACCOUNT_ID_KEY = 'linearJobAccountIdV1';
const ACCOUNT_DATA_KEY = 'linearJobAccountDataV1';
const ACCOUNT_SCOPED_KEYS = [
  OUTBOX_KEY,
  DEAD_LETTER_KEY,
  STATUS_KEY,
  PENDING_KEY,
  SYNC_KEY,
  BOOTSTRAP_CACHE_KEY,
  SNAPSHOTS_KEY,
  'linearJobNotesTags',
  'linearJobCustomRules',
  'linearJobReminders',
  'linearJobRecentJobsV1',
  'linearJobSnippetsV1',
  ACTIVITY_KEY,
  AI_APPLY_STATE_KEY,
];
const RETRY_ALARM = 'linear-job-outbox';
const TRACKING_SCRIPT_PREFIX = 'linear-job-';
const MAX_OUTBOX_ITEMS = 100;
const MAX_DEAD_LETTER_ITEMS = 100;
const MAX_STATUS_CACHE_ENTRIES = 500;
const MAX_SNAPSHOTS = 25;
const STATUS_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const PENDING_TTL_MS = 30 * 60 * 1000;
const RETRY_BASE_MS = 15 * 1000;
const RETRY_MAX_MS = 60 * 60 * 1000;
const MAX_RETRY_ATTEMPTS = 12;
const API_FETCH_TIMEOUT_MS = 30_000;
const OUTBOX_LOCK_TTL_MS = 30_000;
const OUTBOX_LOCK_WAIT_MS = 5_000;
const KNOWN_ATS_HOST =
  /(^|\.)(greenhouse\.io|grnh\.se|lever\.co|myworkdayjobs\.com|myworkdaysite\.com|ashbyhq\.com|smartrecruiters\.com|workable\.com|icims\.com|taleo\.net|ziprecruiter\.com|glassdoor\.[a-z.]+|indeed\.com|dice\.com|wellfound\.com|angel\.co|joinhandshake\.com|breezy\.hr|bamboohr\.com|rippling\.com|gem\.com|jobvite\.com|jazz\.co|applytojob\.com|recruitee\.com|personio\.(de|com)|pinpointhq\.com|dover\.(com|io)|successfactors\.(com|eu)|sapsf\.(com|eu)|eightfold\.ai|fa\.[a-z0-9-]+\.oraclecloud\.com|amazon\.jobs)$/i;
/** Actions that must only come from this extension's UI pages (popup/sidepanel), never foreign extensions or arbitrary page content scripts. */
const PRIVILEGED_ACTIONS = new Set([
  'setSettings',
  'testConnection',
  'save',
  'markApplied',
  'fill',
  'fillSelected',
  'previewAutofill',
  'undoAutofill',
  'enableTracking',
  'disableTracking',
  'flushOutbox',
  'retryDeadLetters',
  'openSidePanel',
  'setStatus',
  'checkDuplicate',
  'saveNotesTags',
  'getNotesTags',
  'setFollowUpReminder',
  'clearFollowUpReminder',
  'getCustomFieldRules',
  'saveCustomFieldRule',
  'deleteCustomFieldRule',
  'getOutboxDetails',
  'deleteOutboxItem',
  'retryOutboxItem',
  'exportApplicationData',
  'aiApply:getState',
  'aiApply:setEnabled',
  'aiApply:runNow',
  'importAndAiApply',
  'getCompanionBootstrap',
  'listResumes',
  'setActiveResume',
  'recommendResumes',
  'downloadResumeFile',
  'scoreAts',
  'listCoverLetters',
  'generateCoverLetter',
  'suggestAnswer',
  'saveAnswer',
  'getIntel',
  'catalogMatch',
  'jobFit',
  'listContacts',
  'clipContact',
  'toggleHighlightKeywords',
  'scanFeedCards',
  'batchSaveJobs',
  'saveSnapshot',
  'getSnapshots',
  'deleteSnapshot',
  'getLearnPrep',
  'listPipeline',
  'patchApplication',
  'getInboxSummary',
  'getOverlayPrefs',
  'setOverlayPrefs',
]);
const DEFAULT_SETTINGS = {
  apiBase: defaultWorkspaceOrigin,
  appBase: `${defaultWorkspaceOrigin}/jobs`,
  connectionToken: '',
};
let flushPromise = null;
let flushForced = false;
/** In-memory serialization for a single service-worker lifetime; paired with a storage lock across SW restarts. */
let outboxLock = Promise.resolve();
let pendingSubmissionLock = Promise.resolve();

class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

class ExtensionStateError extends Error {
  constructor(message, code, status = 0) {
    super(message);
    this.name = 'ExtensionStateError';
    this.code = code;
    this.status = status;
  }
}

async function acquireStorageOutboxLock() {
  const lockId = uniqueId();
  const deadline = Date.now() + OUTBOX_LOCK_WAIT_MS;
  while (Date.now() < deadline) {
    const stored = await extensionApi.storage.local.get(OUTBOX_LOCK_KEY);
    const existing = isRecord(stored[OUTBOX_LOCK_KEY]) ? stored[OUTBOX_LOCK_KEY] : null;
    if (!existing || !Number(existing.expiresAt) || Number(existing.expiresAt) < Date.now()) {
      await extensionApi.storage.local.set({
        [OUTBOX_LOCK_KEY]: { id: lockId, expiresAt: Date.now() + OUTBOX_LOCK_TTL_MS },
      });
      const verify = await extensionApi.storage.local.get(OUTBOX_LOCK_KEY);
      if (verify[OUTBOX_LOCK_KEY]?.id === lockId) return lockId;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new ExtensionStateError(
    'Could not acquire the offline queue lock. Try again shortly.',
    'outbox_lock',
    503,
  );
}

async function renewStorageOutboxLock(lockId) {
  if (!lockId) return;
  const stored = await extensionApi.storage.local.get(OUTBOX_LOCK_KEY);
  if (stored[OUTBOX_LOCK_KEY]?.id === lockId) {
    await extensionApi.storage.local.set({
      [OUTBOX_LOCK_KEY]: { id: lockId, expiresAt: Date.now() + OUTBOX_LOCK_TTL_MS },
    });
  }
}

async function releaseStorageOutboxLock(lockId) {
  const stored = await extensionApi.storage.local.get(OUTBOX_LOCK_KEY);
  if (stored[OUTBOX_LOCK_KEY]?.id === lockId) {
    await extensionApi.storage.local.remove?.(OUTBOX_LOCK_KEY);
    if (!extensionApi.storage.local.remove) {
      await extensionApi.storage.local.set({ [OUTBOX_LOCK_KEY]: null });
    }
  }
}

function withOutboxLock(task) {
  const run = outboxLock.then(
    async () => {
      const lockId = await acquireStorageOutboxLock();
      try {
        return await task(lockId);
      } finally {
        await releaseStorageOutboxLock(lockId).catch(() => {});
      }
    },
    async () => {
      const lockId = await acquireStorageOutboxLock();
      try {
        return await task(lockId);
      } finally {
        await releaseStorageOutboxLock(lockId).catch(() => {});
      }
    },
  );
  outboxLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function withPendingSubmissionLock(task) {
  const run = pendingSubmissionLock.then(task, task);
  pendingSubmissionLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const CONTENT_SCRIPT_ACTIONS = new Set(['watcher:submission', 'watcher:page', 'watcher:ready']);
const BRIDGE_ACTIONS = new Set([
  'bridge:ping',
  'bridge:pair',
  'bridge:openSidePanel',
  'bridge:setAiApplyRunner',
  'bridge:runAiApplyNow',
  'bridge:focusRunTab',
  'bridge:openJob',
  'bridge:getTelemetry',
  'bridge:getRunSnapshot',
]);
const OVERLAY_ACTIONS = new Set([
  'overlay:getState',
  'overlay:save',
  'overlay:autofill',
  'overlay:batchStatus',
  'overlay:suggestAnswer',
  'overlay:openSidePanel',
  'overlay:snoozeDomain',
]);

function isTrustedWorkspaceSenderUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    if (configuredWorkspaceOrigin) return parsed.origin === configuredWorkspaceOrigin;
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'https:') {
      return (
        host === 'linearbits.com' ||
        host === 'www.linearbits.com' ||
        host === 'learn-dev.linearbits.com'
      );
    }
    if (parsed.protocol === 'http:') {
      return host === 'localhost' || host === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

function authorizeMessage(message, sender) {
  const ownId = extensionApi.runtime?.id;
  if (sender?.id && ownId && sender.id !== ownId) {
    return { ok: false, error: 'Unauthorized sender.' };
  }
  const action = message?.action;
  const extensionOrigin =
    typeof extensionApi.runtime?.getURL === 'function' ? extensionApi.runtime.getURL('') : '';
  const isTopFrame = sender?.frameId === 0 || sender?.frameId == null;
  const isOwnExtensionDocument =
    Boolean(extensionOrigin) &&
    isTopFrame &&
    String(sender?.url || '').startsWith(extensionOrigin) &&
    (!sender?.tab?.url || String(sender.tab.url).startsWith(extensionOrigin));

  // Content scripts always attach a web sender.tab — default-deny every action outside explicit narrow allowlists.
  if (sender?.tab && !isOwnExtensionDocument) {
    if (CONTENT_SCRIPT_ACTIONS.has(action)) return null;
    if (OVERLAY_ACTIONS.has(action) && sender.tab.id && isTopFrame) return null;
    if (
      BRIDGE_ACTIONS.has(action) &&
      isTopFrame &&
      isTrustedWorkspaceSenderUrl(sender.url || sender.tab.url)
    ) {
      return null;
    }
    return { ok: false, error: 'Unauthorized sender.' };
  }
  if (!PRIVILEGED_ACTIONS.has(action) && CONTENT_SCRIPT_ACTIONS.has(action)) {
    return null;
  }
  if (PRIVILEGED_ACTIONS.has(action)) {
    return isOwnExtensionDocument ? null : { ok: false, error: 'Unauthorized sender.' };
  }
  if (sender?.url && extensionOrigin && !String(sender.url).startsWith(extensionOrigin)) {
    return { ok: false, error: 'Unauthorized sender.' };
  }
  return null;
}

function successOriginAllowed(submittedUrl, pageUrl) {
  try {
    const submitted = new URL(String(submittedUrl || ''));
    const page = new URL(String(pageUrl || ''));
    if (!/^https?:$/.test(submitted.protocol) || !/^https?:$/.test(page.protocol)) return false;
    if (submitted.origin === page.origin) return true;
    // Allow same-provider ATS confirmation hosts only (avoid cross-ATS false positives).
    if (!KNOWN_ATS_HOST.test(page.hostname) || !KNOWN_ATS_HOST.test(submitted.hostname))
      return false;
    const submittedAts = detectAts(submitted.href);
    const pageAts = detectAts(page.href);
    return submittedAts !== 'generic' && submittedAts === pageAts;
  } catch {
    return false;
  }
}

function cleanBase(value, fallback) {
  try {
    const url = new URL(String(value || fallback));
    const loopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
      throw new Error('HTTPS is required outside local development.');
    }
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

function uniqueId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function shortHash(value) {
  let hash = 0x811c9dc5;
  for (const char of String(value || '')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function boundedText(value, maxLength = 160) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return Array.from(String(value).trim()).slice(0, maxLength).join('');
}

function boundedStringList(value, maxItems = 8, maxLength = 80) {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  return [...new Set(values.map((item) => boundedText(item, maxLength)).filter(Boolean))].slice(
    0,
    maxItems,
  );
}

function boundedNumber(value, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

function sanitizeSalaryInsight(value) {
  if (typeof value === 'string') return boundedText(value, 180);
  if (!isRecord(value)) return undefined;
  const salary = {};
  for (const key of ['formatted', 'display', 'currency', 'period', 'unit']) {
    const text = boundedText(value[key], key === 'currency' ? 12 : 120);
    if (text) salary[key] = text;
  }
  if (typeof value.value === 'string') {
    const text = boundedText(value.value, 120);
    if (text) salary.value = text;
  } else {
    const number = boundedNumber(value.value, 0, 1_000_000_000_000);
    if (number != null) salary.value = number;
  }
  for (const key of ['min', 'max']) {
    const number = boundedNumber(value[key], 0, 1_000_000_000_000);
    if (number != null) salary[key] = number;
  }
  return Object.keys(salary).length ? salary : undefined;
}

function sanitizeSignals(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((signal) => {
      if (typeof signal === 'string') return boundedText(signal, 160);
      if (!isRecord(signal)) return null;
      const sanitized = {};
      for (const key of ['label', 'message', 'kind']) {
        const text = boundedText(signal[key], key === 'message' ? 200 : 80);
        if (text) sanitized[key] = text;
      }
      return Object.keys(sanitized).length ? sanitized : null;
    })
    .filter(Boolean)
    .slice(0, 8);
}

function sanitizeInsights(value) {
  if (!isRecord(value)) return undefined;
  const insights = {};
  const employmentTypes = boundedStringList(value.employmentTypes);
  const workplaceType = boundedText(value.workplaceType, 80);
  const salary = sanitizeSalaryInsight(value.salary);
  const validThrough = boundedText(value.validThrough, 48);
  const seniority = boundedText(value.seniority, 80);
  const skills = boundedStringList(value.skills, 8, 80);
  const completeness = boundedNumber(value.completeness, 0, 100);
  const signals = sanitizeSignals(value.signals);
  if (employmentTypes.length) insights.employmentTypes = employmentTypes;
  if (workplaceType) insights.workplaceType = workplaceType;
  if (salary) insights.salary = salary;
  if (validThrough) insights.validThrough = validThrough;
  if (seniority) insights.seniority = seniority;
  if (skills.length) insights.skills = skills;
  if (completeness != null) insights.completeness = completeness;
  if (signals.length) insights.signals = signals;
  if (isRecord(value.readingTime)) {
    insights.readingTime = {
      minutes: boundedNumber(value.readingTime.minutes, 1, 1000) || 1,
      display: boundedText(value.readingTime.display, 40),
      words: boundedNumber(value.readingTime.words, 0, 1_000_000) || 0,
    };
  }
  if (isRecord(value.complexity)) {
    insights.complexity = {
      level: boundedText(value.complexity.level, 40),
      score: boundedNumber(value.complexity.score, 0, 100) || 0,
      requirementsCount: boundedNumber(value.complexity.requirementsCount, 0, 1000) || 0,
    };
  }
  const companyDomain = boundedText(value.companyDomain, 120);
  if (companyDomain) insights.companyDomain = companyDomain;
  if (isRecord(value.postingHealth)) {
    const health = value.postingHealth;
    const flags = Array.isArray(health.flags)
      ? health.flags
          .filter(isRecord)
          .slice(0, 5)
          .map((flag) => ({
            code: boundedText(flag.code, 40),
            severity: boundedText(flag.severity, 16),
            label: boundedText(flag.label || flag.message, 160),
          }))
          .filter((flag) => flag.code && flag.label)
      : [];
    insights.postingHealth = {
      score: boundedNumber(health.score ?? health.healthScore, 0, 100) ?? 0,
      level: boundedText(health.level, 24),
      ...(boundedNumber(health.ageDays, 0, 3650) != null
        ? { ageDays: boundedNumber(health.ageDays, 0, 3650) }
        : {}),
      reposted: Boolean(health.reposted),
      ...(flags.length ? { flags } : {}),
    };
  }
  if (isRecord(value.policySignals)) {
    const policy = value.policySignals;
    const onsiteDays = boundedNumber(policy.onsiteDays, 0, 7);
    const evidence = boundedStringList(policy.evidence, 4, 140);
    insights.policySignals = {
      sponsorship: boundedText(policy.sponsorship, 24) || 'unspecified',
      clearance: boundedText(policy.clearance, 60) || 'none',
      citizenshipRequired: Boolean(policy.citizenshipRequired),
      relocation: boundedText(policy.relocation, 24) || 'unspecified',
      ...(onsiteDays != null ? { onsiteDays } : {}),
      ...(evidence.length ? { evidence } : {}),
    };
  }
  // LinkedIn's "Over 100 applicants" line: { count, display, qualifier }.
  const applicants = isRecord(value.applicants)
    ? {
        count: boundedNumber(value.applicants.count, 0, 1_000_000),
        display: boundedText(value.applicants.display, 60),
        qualifier: ['over', 'under', 'exact'].includes(value.applicants.qualifier)
          ? value.applicants.qualifier
          : 'unknown',
      }
    : typeof value.applicants === 'number'
      ? { count: boundedNumber(value.applicants, 0, 1_000_000), display: '', qualifier: 'exact' }
      : null;
  if (applicants && (applicants.count != null || applicants.display))
    insights.applicants = applicants;
  return Object.keys(insights).length ? insights : undefined;
}

function isoTimestamp(value) {
  const parsed = Date.parse(String(value || ''));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

async function getSettings() {
  const stored = await extensionApi.storage.local.get(SETTINGS_KEY);
  const value = stored[SETTINGS_KEY] || {};
  return {
    apiBase: cleanBase(value.apiBase, DEFAULT_SETTINGS.apiBase),
    appBase: cleanBase(value.appBase, DEFAULT_SETTINGS.appBase),
    connectionToken: String(value.connectionToken || ''),
    refreshTrackedJobs: value.refreshTrackedJobs === true,
  };
}

async function publicSettings() {
  const settings = await getSettings();
  return {
    apiBase: settings.apiBase,
    appBase: settings.appBase,
    connected: Boolean(settings.connectionToken),
    refreshTrackedJobs: settings.refreshTrackedJobs,
  };
}

async function saveSettings(input) {
  const current = await getSettings();
  const nextApiBase = cleanBase(input?.apiBase, current.apiBase);
  const nextAppBase = cleanBase(input?.appBase, current.appBase);
  const apiBaseChanged = nextApiBase !== current.apiBase;
  const providedToken =
    typeof input?.connectionToken === 'string' && input.connectionToken.trim()
      ? input.connectionToken.trim()
      : '';
  // Never inherit a Bearer token across apiBase origins — that is the token-exfiltration path.
  let nextToken = apiBaseChanged ? providedToken : providedToken || current.connectionToken;
  if (input?.clearToken) nextToken = '';

  let accountId = '';
  if (nextToken && (apiBaseChanged || providedToken || !current.connectionToken)) {
    const verified = await testConnectionSettings({
      apiBase: nextApiBase,
      appBase: nextAppBase,
      connectionToken: nextToken,
    });
    accountId = `${nextApiBase}|${verified.profileId}`;
  }
  let verifiedPreviousId = '';
  const storedIdentity = accountId
    ? (await extensionApi.storage.local.get(ACCOUNT_ID_KEY))[ACCOUNT_ID_KEY]
    : '';
  if (
    accountId &&
    !storedIdentity &&
    current.connectionToken &&
    (current.apiBase !== nextApiBase || current.connectionToken !== nextToken)
  ) {
    try {
      const previous = await testConnectionSettings(current);
      verifiedPreviousId = `${current.apiBase}|${previous.profileId}`;
    } catch {
      // A revoked legacy token cannot establish ownership of its local queue.
    }
  }

  const next = {
    apiBase: nextApiBase,
    appBase: nextAppBase,
    connectionToken: nextToken,
    refreshTrackedJobs:
      nextToken === current.connectionToken && !apiBaseChanged
        ? typeof input?.refreshTrackedJobs === 'boolean'
          ? input.refreshTrackedJobs
          : current.refreshTrackedJobs
        : false,
  };
  await withOutboxLock(async () => {
    const latest = await getSettings();
    if (latest.apiBase !== current.apiBase || latest.connectionToken !== current.connectionToken) {
      throw new Error('The connection changed while saving. Try again.');
    }
    if (!accountId) {
      if (current.connectionToken && !next.connectionToken) {
        const stored = await extensionApi.storage.local.get(AI_APPLY_STATE_KEY);
        const runnerState = stored[AI_APPLY_STATE_KEY];
        if (
          runnerState?.enabled ||
          runnerState?.active ||
          runnerState?.pendingFinish ||
          aiApplyRunner.isBusy()
        ) {
          throw new Error('Pause AI Apply and let its current run finish before disconnecting.');
        }
      }
      await extensionApi.storage.local.set({ [SETTINGS_KEY]: next });
      return;
    }

    const stored = await extensionApi.storage.local.get([
      ACCOUNT_ID_KEY,
      ACCOUNT_DATA_KEY,
      ...ACCOUNT_SCOPED_KEYS,
    ]);
    let previousId = String(stored[ACCOUNT_ID_KEY] || '');
    if (!previousId && current.connectionToken) {
      if (current.apiBase === nextApiBase && current.connectionToken === nextToken) {
        previousId = accountId;
      } else {
        previousId = verifiedPreviousId;
      }
    }
    const hasLocalData = ACCOUNT_SCOPED_KEYS.some((key) => stored[key] != null);
    const switching = (previousId && previousId !== accountId) || (!previousId && hasLocalData);
    if (switching) {
      const runnerState = stored[AI_APPLY_STATE_KEY];
      if (
        runnerState?.enabled ||
        runnerState?.active ||
        runnerState?.pendingFinish ||
        aiApplyRunner.isBusy()
      ) {
        throw new Error('Pause AI Apply and let its current run finish before changing accounts.');
      }
      if (
        !previousId &&
        ((stored[OUTBOX_KEY] || []).length || (stored[DEAD_LETTER_KEY] || []).length)
      ) {
        throw new Error(
          'Pending updates belong to an unverified previous account. Reconnect it, or retry failed updates, export the queue, and clear pending updates before changing accounts.',
        );
      }
      const archives = isRecord(stored[ACCOUNT_DATA_KEY]) ? { ...stored[ACCOUNT_DATA_KEY] } : {};
      archives[previousId || 'legacy:unidentified'] = Object.fromEntries(
        ACCOUNT_SCOPED_KEYS.map((key) => [key, stored[key] ?? null]),
      );
      const restored = isRecord(archives[accountId]) ? archives[accountId] : {};
      const defaults = {
        [OUTBOX_KEY]: [],
        [DEAD_LETTER_KEY]: [],
        [STATUS_KEY]: {},
        [PENDING_KEY]: {},
        [BOOTSTRAP_CACHE_KEY]: null,
        [SNAPSHOTS_KEY]: [],
        linearJobNotesTags: {},
        linearJobCustomRules: [],
        linearJobReminders: {},
        linearJobRecentJobsV1: [],
        [AI_APPLY_STATE_KEY]: { enabled: false },
      };
      const scoped = Object.fromEntries(
        ACCOUNT_SCOPED_KEYS.map((key) => [key, restored[key] ?? defaults[key] ?? null]),
      );
      scoped[AI_APPLY_STATE_KEY] = { ...scoped[AI_APPLY_STATE_KEY], enabled: false };
      await extensionApi.storage.local.set({
        ...scoped,
        [ACCOUNT_DATA_KEY]: archives,
        [ACCOUNT_ID_KEY]: accountId,
        [SETTINGS_KEY]: next,
      });
      const previousReminders = stored.linearJobReminders || {};
      for (const key of Object.keys(previousReminders)) {
        await extensionApi.alarms?.clear?.(`${REMINDER_ALARM_PREFIX}${key}`);
      }
      for (const [key, reminder] of Object.entries(scoped.linearJobReminders || {})) {
        const when = Date.parse(reminder?.targetDate || '');
        if (when > Date.now()) {
          extensionApi.alarms?.create?.(`${REMINDER_ALARM_PREFIX}${key}`, { when });
        }
      }
    } else {
      await extensionApi.storage.local.set({ [SETTINGS_KEY]: next, [ACCOUNT_ID_KEY]: accountId });
    }
  });
  const settings = await publicSettings();
  const reconnectRequested = Boolean(providedToken && next.connectionToken);
  if (
    next.connectionToken &&
    (next.connectionToken !== current.connectionToken || reconnectRequested)
  ) {
    await resumeAuthenticationOperations();
  }
  if (settings.connected) flushOutbox(false).catch(() => {});
  return settings;
}

async function apiRequestWithSettings(settings, path, options = {}) {
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (settings.connectionToken) headers.Authorization = `Bearer ${settings.connectionToken}`;
  if (options.body != null) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`${settings.apiBase}${API_PREFIX}${path}`, {
      method: options.method || 'GET',
      credentials: 'omit',
      headers,
      body: options.body == null ? undefined : JSON.stringify(options.body),
      signal: options.signal ?? AbortSignal.timeout(API_FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      throw new ApiError('Linear Job API request timed out.', 408);
    }
    throw new ApiError(error?.message || 'Linear Job API request failed.', 0);
  }
  if (response.status === 204) return {};
  let body;
  try {
    body = await response.json();
  } catch (error) {
    if (response.ok) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
        throw new ApiError('Linear Job API request timed out.', 408);
      }
      throw new ApiError('Linear Job API returned an unreadable response.', 502);
    }
  }
  if (!response.ok) {
    const message =
      body?.error ||
      body?.message ||
      (response.status === 401 || response.status === 403
        ? 'Connect the extension with a fresh token from Linear Job.'
        : `Linear Job API returned HTTP ${response.status}.`);
    throw new ApiError(message, response.status);
  }
  return body;
}

async function apiRequest(path, options = {}, settings = null) {
  const connection = settings || (await getSettings());
  let result;
  let failure;
  try {
    result = await apiRequestWithSettings(connection, path, options);
  } catch (error) {
    failure = error;
  }
  await requireCurrentConnection(connection);
  if (failure) throw failure;
  return result;
}

async function connectionIsCurrent(settings) {
  const current = await getSettings();
  return (
    current.apiBase === settings.apiBase && current.connectionToken === settings.connectionToken
  );
}

async function requireCurrentConnection(connection) {
  if (!(await connectionIsCurrent(connection))) {
    throw new ExtensionStateError(
      'The connection changed. Refresh and try again.',
      'connection_changed',
      409,
    );
  }
}

async function testConnectionSettings(input) {
  const current = await getSettings();
  const candidate = {
    apiBase: cleanBase(input?.apiBase, ''),
    appBase: cleanBase(input?.appBase, ''),
    connectionToken:
      typeof input?.connectionToken === 'string' && input.connectionToken.trim()
        ? input.connectionToken.trim()
        : current.connectionToken,
  };
  if (!candidate.apiBase || !candidate.appBase) {
    throw new Error('Linear Job service URLs must use HTTPS outside local development.');
  }
  if (!candidate.connectionToken) throw new Error('Paste a Linear Job connection token first.');
  const body = await apiRequestWithSettings(candidate, '/bootstrap');
  const profileId = boundedText(body?.profile?.profileId, 80);
  if (!profileId) throw new Error('Linear Job did not identify the connected profile.');
  return { apiVersion: boundedText(body.apiVersion, 32), profileId };
}

async function fetchBootstrap(settings) {
  const body = await apiRequest('/bootstrap', {}, settings);
  const profile = body.profile || body.applicantProfile || body.vault || {};
  const answers = Array.isArray(body.answers) ? body.answers : [];
  return { ...body, profile, answers };
}

const KNOWN_STATUSES = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn'];
const STATUS_RANK = {
  saved: 0,
  applied: 1,
  interviewing: 2,
  offer: 3,
  rejected: 4,
  withdrawn: 4,
};

function validLifecycleStatus(value) {
  const normalized = String(value || '').toLowerCase();
  return KNOWN_STATUSES.includes(normalized) ? normalized : '';
}

function normalizeStatus(body) {
  const value = String(body?.status || body?.application?.status || '').toLowerCase();
  if (KNOWN_STATUSES.includes(value)) return value;
  if (['interested', 'tracked'].includes(value)) return 'saved';
  return 'untracked';
}

// The by-url capture response scores the job against the active resume
// (matchScore/matchVerdict); /applications/status does not, so the cached
// copy is the only place the popup can read it back from.
function matchFields(source) {
  const score = Number(source?.matchScore);
  if (!Number.isFinite(score)) return {};
  const verdict = typeof source?.matchVerdict === 'string' ? source.matchVerdict : '';
  return { matchScore: Math.round(score), ...(verdict ? { matchVerdict: verdict } : {}) };
}

async function readStatusCache() {
  const stored = await extensionApi.storage.local.get(STATUS_KEY);
  return isRecord(stored[STATUS_KEY]) ? stored[STATUS_KEY] : {};
}

function staleRecord(record, now, ttl) {
  if (!isRecord(record)) return true;
  const timestamp = Date.parse(String(record.updatedAt || record.submittedAt || ''));
  return !Number.isFinite(timestamp) || now - timestamp > ttl;
}

function trimStatusCache(cache, now = Date.now()) {
  return Object.fromEntries(
    Object.entries(cache)
      .filter(([, record]) => !staleRecord(record, now, STATUS_CACHE_TTL_MS))
      .sort(([, left], [, right]) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
      .slice(0, MAX_STATUS_CACHE_ENTRIES),
  );
}

async function cacheStatus(job, status, extra = {}) {
  const cache = await readStatusCache();
  const previous =
    (job.fingerprint && isRecord(cache[job.fingerprint]) && cache[job.fingerprint]) ||
    (job.canonicalUrl && isRecord(cache[job.canonicalUrl]) && cache[job.canonicalUrl]) ||
    {};
  const title = boundedText(job.title, 300) || boundedText(previous.title, 300);
  const company = boundedText(job.company, 300) || boundedText(previous.company, 300);
  const location = boundedText(job.location, 300) || boundedText(previous.location, 300);
  const record = {
    status,
    canonicalUrl: job.canonicalUrl,
    fingerprint: job.fingerprint,
    ...(title ? { title } : {}),
    ...(company ? { company } : {}),
    ...(location ? { location } : {}),
    updatedAt: new Date().toISOString(),
    ...extra,
  };
  if (job.fingerprint) cache[job.fingerprint] = record;
  if (job.canonicalUrl) cache[job.canonicalUrl] = record;
  await extensionApi.storage.local.set({ [STATUS_KEY]: trimStatusCache(cache) });
  return record;
}

async function cachedStatus(job) {
  const cache = await readStatusCache();
  const record = cache[job.fingerprint] || cache[job.canonicalUrl];
  return record && !staleRecord(record, Date.now(), STATUS_CACHE_TTL_MS)
    ? record
    : { status: 'untracked' };
}

async function cleanupStaleState(now = Date.now()) {
  const [cache, storedPending] = await Promise.all([
    readStatusCache(),
    extensionApi.storage.local.get(PENDING_KEY),
  ]);
  const pending = isRecord(storedPending[PENDING_KEY]) ? storedPending[PENDING_KEY] : {};
  const cleanCache = trimStatusCache(cache, now);
  const cleanPending = Object.fromEntries(
    Object.entries(pending).filter(([, record]) => {
      if (!isRecord(record)) return false;
      const submittedAt = Number(record.submittedAt || 0);
      return Number.isFinite(submittedAt) && submittedAt > 0 && now - submittedAt <= PENDING_TTL_MS;
    }),
  );
  const cacheRemoved = Object.keys(cache).length - Object.keys(cleanCache).length;
  const pendingRemoved = Object.keys(pending).length - Object.keys(cleanPending).length;
  if (cacheRemoved || pendingRemoved) {
    await extensionApi.storage.local.set({ [STATUS_KEY]: cleanCache, [PENDING_KEY]: cleanPending });
  }
  return { cacheRemoved, pendingRemoved };
}

async function lookupStatus(job) {
  const cached = await cachedStatus(job);
  if (!isValidatedJob(job)) return { ...cached, skipped: true, reason: 'not-a-job-page' };
  const settings = await getSettings();
  if (!settings.connectionToken) return { ...cached, offline: true, disconnected: true };
  try {
    const statusOptions = {
      method: 'POST',
      body: {
        url: job.canonicalUrl,
        ats: job.ats || 'generic',
        externalJobId: job.externalId || '',
        ...(job.applyUrl ? { applyUrl: canonicalizeJobUrl(boundedText(job.applyUrl, 2000)) } : {}),
      },
    };
    const body = await apiRequest('/applications/status', statusOptions, settings);
    const status = normalizeStatus(body);
    return withOutboxLock(async () => {
      if (!(await connectionIsCurrent(settings))) return { status: 'untracked', offline: true };
      // The server has no record yet while a write for this job is still queued;
      // keeping the cached 'queued' record stops the popup from contradicting the outbox.
      if (status === 'untracked' && (await hasPendingWrite(job))) {
        return { ...cached, offline: false, application: body.application || null };
      }
      return {
        ...(await cacheStatus(job, status, { offline: false, ...matchFields(cached) })),
        application: body.application || null,
      };
    });
  } catch (error) {
    if (error?.code === 'connection_changed') return { status: 'untracked', offline: true };
    return { ...cached, offline: true, error: error?.message || String(error) };
  }
}

function isValidatedJob(job) {
  if (!isRecord(job) || !job.canonicalUrl) return false;
  const detection = isRecord(job.detection) ? job.detection : {};
  const confidence = boundedNumber(detection.confidence, 0, 1) ?? 0;
  const method = boundedText(detection.method, 80).toLowerCase();
  const ats = boundedText(job.ats, 40).toLowerCase();
  const title = boundedText(job.title, 300);
  const company = boundedText(job.company, 300);
  const description = boundedText(job.description, 1000);
  if (method === 'json-ld' && title) return true;
  if (ats && ats !== 'generic' && boundedText(job.externalId, 300)) return true;
  return confidence >= 0.68 && Boolean(title && (company || description.length >= 80));
}

function applicationPayload(job, status, evidence, clientEventId, options = {}) {
  const canonicalUrl = canonicalizeJobUrl(job.canonicalUrl || job.url);
  const normalizedJob = {
    ...job,
    canonicalUrl,
    fingerprint: job.fingerprint || fingerprintJob({ ...job, canonicalUrl }),
  };
  const sourceDetection = isRecord(normalizedJob.detection) ? normalizedJob.detection : {};
  const method = boundedText(sourceDetection.method, 80);
  const confidence = boundedNumber(sourceDetection.confidence, 0, 1);
  const insights = sanitizeInsights(normalizedJob.insights);
  const detection = {
    ...(method ? { method } : {}),
    ...(confidence != null ? { confidence } : {}),
    fingerprint: boundedText(normalizedJob.fingerprint, 256),
    source: boundedText(normalizedJob.source, 120),
    employmentType: boundedText(normalizedJob.employmentType, 120),
    salary: boundedText(normalizedJob.salary, 180),
    datePosted: boundedText(normalizedJob.datePosted, 48),
    validThrough: boundedText(normalizedJob.validThrough, 48),
    detectedAt: isoTimestamp(normalizedJob.detectedAt) || new Date().toISOString(),
    evidence: boundedText(evidence || 'manual', 80),
    extensionVersion: boundedText(extensionApi.runtime?.getManifest?.()?.version || '0.3.0', 32),
    ...(insights ? { insights } : {}),
  };
  fitDetectionBudget(detection);
  const normalizedStatus = validLifecycleStatus(status) || 'saved';
  const catalogJobId = catalogJobIdFrom(options?.catalogJobId ?? normalizedJob.catalogJobId);
  const applyUrl = canonicalizeJobUrl(boundedText(normalizedJob.applyUrl, 2000));
  const post = postCapture(normalizedJob.post);
  const notes = boundedText(options?.notes ?? job.notes, 5000);
  const tags = boundedStringList(options?.tags ?? job.tags, 16, 40);
  const snapshot = boundedText(options?.snapshot ?? normalizedJob.snapshotMarkdown, 24000);
  const resumeId = boundedText(options?.resumeId ?? job.resumeId, 80);
  const resumeVariantId = boundedText(options?.resumeVariantId ?? job.resumeVariantId, 80);
  return {
    clientEventId,
    ...(options.refreshOnly ? { refreshOnly: true } : {}),
    url: canonicalUrl,
    canonicalUrl,
    ats: boundedText(normalizedJob.ats || 'generic', 40) || 'generic',
    externalJobId: boundedText(normalizedJob.externalId || '', 300),
    status: normalizedStatus,
    title: boundedText(normalizedJob.title, 300),
    company: boundedText(normalizedJob.company, 300),
    location: boundedText(normalizedJob.location, 300),
    description: boundedText(normalizedJob.description, 20000),
    ...(snapshot ? { snapshot } : {}),
    ...(notes ? { notes } : {}),
    ...(resumeId ? { resumeId } : {}),
    ...(resumeVariantId ? { resumeVariantId } : {}),
    ...(tags.length ? { tags } : {}),
    ...(catalogJobId ? { catalogJobId } : {}),
    ...(applyUrl && applyUrl !== canonicalUrl ? { applyUrl } : {}),
    ...(post ? { post } : {}),
    detection,
    ...(normalizedStatus === 'applied' ? { appliedAt: new Date().toISOString() } : {}),
  };
}

// The API rejects detection payloads over 8 KiB; shed the optional insight
// blocks (largest first) instead of letting a save fail terminally.
const DETECTION_BUDGET_BYTES = 7600;
function fitDetectionBudget(detection) {
  const size = () => new TextEncoder().encode(JSON.stringify(detection)).length;
  if (!isRecord(detection.insights) || size() <= DETECTION_BUDGET_BYTES) return detection;
  for (const key of ['signals', 'policySignals', 'postingHealth', 'complexity', 'readingTime']) {
    delete detection.insights[key];
    if (size() <= DETECTION_BUDGET_BYTES) return detection;
  }
  delete detection.insights;
  return detection;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function catalogJobIdFrom(value) {
  const id = boundedText(value, 64);
  return UUID_PATTERN.test(id) ? id.toLowerCase() : '';
}

// Only the attribution strings of a LinkedIn post travel with the capture; the
// post text already rides along as the description.
function postCapture(post) {
  if (!isRecord(post)) return null;
  const out = {};
  for (const key of ['kind', 'author', 'authorHeadline', 'authorUrl', 'url', 'postedAgo']) {
    const value = boundedText(post[key], 300);
    if (value) out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

const CATALOG_MATCH_TTL_MS = 10 * 60_000;
const catalogMatchCache = new Map();

// Keyed by connection too: a lookup can return the paired account's own clips.
function catalogMatchKey(job, settings) {
  return [
    settings.apiBase,
    settings.connectionToken,
    job.fingerprint || job.canonicalUrl || '',
    canonicalizeJobUrl(job.applyUrl || ''),
    boundedText(job.location, 300).toLowerCase(),
    boundedText(job.title, 160).toLowerCase(),
    boundedText(job.company, 160).toLowerCase(),
  ].join('|');
}

async function catalogMatch(job, { force = false } = {}) {
  if (!isRecord(job)) return { matched: false, confidence: 'none', skipped: true };
  const title = boundedText(job.title, 300);
  const company = boundedText(job.company, 300);
  const canonicalUrl = canonicalizeJobUrl(job.canonicalUrl || job.url || '');
  if (!canonicalUrl && !(title && company)) {
    return { matched: false, confidence: 'none', skipped: true };
  }
  const settings = await getSettings();
  if (!settings.connectionToken) return { matched: false, confidence: 'none', disconnected: true };
  const key = catalogMatchKey({ ...job, canonicalUrl }, settings);
  const cached = catalogMatchCache.get(key);
  if (!force && cached && Date.now() - cached.at < CATALOG_MATCH_TTL_MS) {
    return { ...cached.result, cached: true };
  }
  try {
    const body = await apiRequest(
      '/catalog/match',
      {
        method: 'POST',
        body: {
          url: canonicalUrl,
          applyUrl: canonicalizeJobUrl(boundedText(job.applyUrl, 2000)),
          ats: boundedText(job.ats || 'generic', 40) || 'generic',
          externalJobId: boundedText(job.externalId, 300),
          title,
          company,
          location: boundedText(job.location, 300),
        },
      },
      settings,
    );
    const result = isRecord(body) ? body : { matched: false, confidence: 'none' };
    if (!result.unavailable) catalogMatchCache.set(key, { at: Date.now(), result });
    if (catalogMatchCache.size > 40)
      catalogMatchCache.delete(catalogMatchCache.keys().next().value);
    return result;
  } catch (error) {
    // An older API without the endpoint is not an error worth surfacing.
    if (error?.status === 404 || error?.status === 405) {
      return { matched: false, confidence: 'none', unavailable: true };
    }
    return { matched: false, confidence: 'none', offline: true, error: error?.message || '' };
  }
}

const JOB_FIT_TTL_MS = 2 * 60_000;
const jobFitCache = new Map();
const jobFitRequests = new Map();
let jobFitResumeVersion = 0;

async function fetchExtensionJobFit(job, { force = false } = {}) {
  if (!isRecord(job)) return { matched: false, skipped: true };
  const title = boundedText(job.title, 300);
  const company = boundedText(job.company, 300);
  const description = boundedText(job.description || job.jd || '', 12000);
  const canonicalUrl = canonicalizeJobUrl(job.canonicalUrl || job.url || '');
  if (!canonicalUrl && !(title && company) && !description) {
    return { matched: false, skipped: true };
  }
  const settings = await getSettings();
  if (!settings.connectionToken) return { matched: false, disconnected: true };
  const body = {
    url: canonicalUrl,
    applyUrl: canonicalizeJobUrl(boundedText(job.applyUrl, 2000)),
    ats: boundedText(job.ats || 'generic', 40) || 'generic',
    externalJobId: boundedText(job.externalId, 300),
    title,
    company,
    location: boundedText(job.location, 300),
    description,
  };
  const resumeVersion = jobFitResumeVersion;
  const key = JSON.stringify([settings.apiBase, settings.connectionToken, resumeVersion, body]);
  const cached = jobFitCache.get(key);
  if (!force && cached && Date.now() - cached.at < JOB_FIT_TTL_MS) {
    return { ...cached.result, cached: true };
  }
  const pending = jobFitRequests.get(key);
  if (pending) return pending;
  const request = apiRequest('/job-fit', { method: 'POST', body }, settings)
    .then((data) => {
      const result = isRecord(data) ? data : { matched: false };
      if (jobFitResumeVersion === resumeVersion) {
        jobFitCache.set(key, { at: Date.now(), result });
        if (jobFitCache.size > 40) jobFitCache.delete(jobFitCache.keys().next().value);
      }
      return result;
    })
    .catch((error) => {
      if (error?.status === 404 || error?.status === 405) {
        return { matched: false, unavailable: true };
      }
      return { matched: false, offline: true, error: error?.message || '' };
    })
    .finally(() => jobFitRequests.delete(key));
  jobFitRequests.set(key, request);
  return request;
}

async function readOutbox() {
  const stored = await extensionApi.storage.local.get(OUTBOX_KEY);
  return Array.isArray(stored[OUTBOX_KEY]) ? stored[OUTBOX_KEY] : [];
}

async function writeOutbox(outbox) {
  if (!Array.isArray(outbox) || outbox.length > MAX_OUTBOX_ITEMS) {
    throw new ExtensionStateError(
      `The offline queue is full (${MAX_OUTBOX_ITEMS} updates). Reconnect, then retry from Job Companion before saving more jobs.`,
      'outbox_full',
      507,
    );
  }
  await extensionApi.storage.local.set({ [OUTBOX_KEY]: outbox });
}

async function readDeadLetters() {
  const stored = await extensionApi.storage.local.get(DEAD_LETTER_KEY);
  return Array.isArray(stored[DEAD_LETTER_KEY]) ? stored[DEAD_LETTER_KEY] : [];
}

async function writeDeadLetters(deadLetters) {
  if (!Array.isArray(deadLetters) || deadLetters.length > MAX_DEAD_LETTER_ITEMS) {
    throw new ExtensionStateError(
      'Dead-letter storage is full. No failed update was discarded.',
      'dead_letter_full',
      507,
    );
  }
  await extensionApi.storage.local.set({ [DEAD_LETTER_KEY]: deadLetters });
}

function appendDeadLetter(deadLetters, operation) {
  const index = deadLetters.findIndex((item) => operationKey(item) === operationKey(operation));
  if (index >= 0) {
    const existing = deadLetters[index];
    const merged = coalesceOperation(existing, operation);
    deadLetters[index] = {
      ...merged,
      attempts: Math.max(Number(existing.attempts || 0), Number(operation.attempts || 0)),
      terminal: true,
      paused: false,
      pauseReason: '',
      terminalAt: operation.terminalAt || existing.terminalAt,
      terminalStatus: Number(operation.terminalStatus || existing.terminalStatus || 0),
      terminalReason: operation.terminalReason || existing.terminalReason,
      nextAttemptAt: null,
      lastBackoffMs: 0,
      lastError: operation.lastError || existing.lastError,
      lastErrorCode: operation.lastErrorCode || existing.lastErrorCode,
    };
    return true;
  }
  if (deadLetters.length >= MAX_DEAD_LETTER_ITEMS) return false;
  deadLetters.push(operation);
  return true;
}

function operationKey(operation) {
  return boundedText(operation?.payload?.canonicalUrl || operation?.payload?.url, 2048);
}

async function hasPendingWrite(job) {
  const key = boundedText(job?.canonicalUrl, 2048);
  if (!key) return false;
  const outbox = await readOutbox();
  return outbox.some((operation) => !operation?.terminal && operationKey(operation) === key);
}

function coalesceOperation(existing, incoming) {
  const existingPayload = isRecord(existing.payload) ? existing.payload : {};
  const incomingPayload = isRecord(incoming.payload) ? incoming.payload : {};
  const existingDetection = isRecord(existingPayload.detection) ? existingPayload.detection : {};
  const incomingDetection = isRecord(incomingPayload.detection) ? incomingPayload.detection : {};
  const existingStatus = validLifecycleStatus(existingPayload.status) || 'saved';
  const incomingStatus = validLifecycleStatus(incomingPayload.status) || 'saved';
  const status =
    incomingDetection.evidence === 'status-override'
      ? incomingStatus
      : (STATUS_RANK[incomingStatus] ?? 0) >= (STATUS_RANK[existingStatus] ?? 0)
        ? incomingStatus
        : existingStatus;
  const existingInsights = isRecord(existingDetection.insights) ? existingDetection.insights : {};
  const incomingInsights = isRecord(incomingDetection.insights) ? incomingDetection.insights : {};
  const payload = {
    ...existingPayload,
    ...incomingPayload,
    clientEventId: existing.id,
    status,
    detection: {
      ...existingDetection,
      ...incomingDetection,
      ...((Object.keys(existingInsights).length || Object.keys(incomingInsights).length) && {
        insights: { ...existingInsights, ...incomingInsights },
      }),
    },
  };
  if (existingPayload.refreshOnly !== true || incomingPayload.refreshOnly !== true) {
    delete payload.refreshOnly;
  }
  for (const key of ['title', 'company', 'location', 'description']) {
    if (!incomingPayload[key] && existingPayload[key]) payload[key] = existingPayload[key];
  }
  if (status === 'applied') {
    payload.appliedAt =
      existingPayload.appliedAt || incomingPayload.appliedAt || new Date().toISOString();
  } else if (status === 'saved') {
    delete payload.appliedAt;
  } else if (incomingPayload.appliedAt || existingPayload.appliedAt) {
    payload.appliedAt = incomingPayload.appliedAt || existingPayload.appliedAt;
  }
  fitDetectionBudget(payload.detection);
  // A write may have landed even if its acknowledgment was lost. Reusing its
  // ID for changed data would return the prior result without applying the edit.
  if (JSON.stringify(payload) !== JSON.stringify(existingPayload)) {
    payload.clientEventId = uniqueId();
  }
  const authenticationPaused = existing?.paused && existing.pauseReason === 'authentication';
  const terminal = Boolean(existing?.terminal);
  return {
    ...existing,
    id: payload.clientEventId,
    payload,
    terminal,
    paused: authenticationPaused,
    pauseReason: authenticationPaused ? 'authentication' : '',
    nextAttemptAt: authenticationPaused || terminal ? null : 0,
    lastBackoffMs: authenticationPaused || terminal ? existing.lastBackoffMs : 0,
    lastError: authenticationPaused || terminal ? existing.lastError : '',
    lastErrorCode: authenticationPaused || terminal ? existing.lastErrorCode : '',
    coalescedCount: Math.max(0, Number(existing.coalescedCount || 0)) + 1,
    updatedAt: new Date().toISOString(),
  };
}

async function enqueue(job, status, evidence, connection, options = {}) {
  return withOutboxLock(async () => {
    await requireCurrentConnection(connection);
    const id = uniqueId();
    const payload = applicationPayload(job, status, evidence, id, options);
    const outbox = await readOutbox();
    const timestamp = new Date().toISOString();
    const operation = {
      id,
      kind: 'application-upsert',
      payload,
      attempts: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
      lastAttemptAt: null,
      nextAttemptAt: 0,
      lastBackoffMs: 0,
      lastError: '',
      lastErrorCode: '',
      coalescedCount: 0,
      terminal: false,
      paused: false,
      pauseReason: '',
    };
    const key = operationKey(operation);
    const existingIndex = key ? outbox.findIndex((item) => operationKey(item) === key) : -1;
    if (existingIndex < 0 && outbox.length >= MAX_OUTBOX_ITEMS) {
      throw new ExtensionStateError(
        `The offline queue is full (${MAX_OUTBOX_ITEMS} updates). Reconnect, then retry from Job Companion before saving more jobs.`,
        'outbox_full',
        507,
      );
    }
    const queuedOperation =
      existingIndex >= 0 ? coalesceOperation(outbox[existingIndex], operation) : operation;
    if (existingIndex >= 0) outbox[existingIndex] = queuedOperation;
    else outbox.push(queuedOperation);
    await writeOutbox(outbox);
    await cacheStatus(
      {
        canonicalUrl: payload.canonicalUrl,
        fingerprint: payload.detection.fingerprint,
        title: queuedOperation.payload.title,
        company: queuedOperation.payload.company,
        location: queuedOperation.payload.location,
      },
      queuedOperation.payload.status,
      { queued: true },
    );
    return queuedOperation;
  });
}

async function deliver(operation) {
  const result = await apiRequest('/applications/by-url', {
    method: 'PUT',
    headers: { 'Idempotency-Key': operation.id },
    body: operation.payload,
  });
  if (normalizeStatus(result) === 'untracked') {
    throw new ApiError('Linear Job did not acknowledge the saved application.', 502);
  }
  return result;
}

function retryDelay(attempts) {
  const exponent = Math.min(8, Math.max(0, Number(attempts || 1) - 1));
  const base = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** exponent);
  const jitter = 0.75 + Math.random() * 0.5;
  return Math.min(RETRY_MAX_MS, Math.max(5_000, Math.round(base * jitter)));
}

function retryError(error) {
  const status = Number(error?.status || 0);
  if (status === 401 || status === 403)
    return { code: 'authentication', message: 'Reconnect Linear Job.' };
  if (status === 408) return { code: 'timeout', message: 'Request timed out; retry scheduled.' };
  if (status === 429) return { code: 'rate_limited', message: 'Service is busy; retry scheduled.' };
  if (status >= 500) return { code: 'server', message: 'Service unavailable; retry scheduled.' };
  if (status >= 400) return { code: 'request', message: 'Request rejected; review required.' };
  return { code: 'network', message: 'Network unavailable; retry scheduled.' };
}

function retryDisposition(error, attempts) {
  const status = Number(error?.status || 0);
  if (status === 401 || status === 403) return 'authentication';
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return 'terminal';
  if (attempts >= MAX_RETRY_ATTEMPTS) return 'terminal';
  return 'retry';
}

async function resumeAuthenticationOperations() {
  return withOutboxLock(async () => {
    const outbox = await readOutbox();
    let resumed = 0;
    const next = outbox.map((operation) => {
      if (!operation?.paused || operation.pauseReason !== 'authentication') return operation;
      resumed += 1;
      return {
        ...operation,
        attempts: 0,
        paused: false,
        pauseReason: '',
        nextAttemptAt: 0,
        lastBackoffMs: 0,
        lastError: '',
        lastErrorCode: '',
        updatedAt: new Date().toISOString(),
      };
    });
    if (resumed) await writeOutbox(next);
    return resumed;
  });
}

async function updateLastSync(next) {
  const stored = await extensionApi.storage.local.get(SYNC_KEY);
  const current = isRecord(stored[SYNC_KEY]) ? stored[SYNC_KEY] : {};
  const value = { ...current, ...next };
  await extensionApi.storage.local.set({ [SYNC_KEY]: value });
  return value;
}

function operationForRetry(operation) {
  const {
    deadLetterOverflow: _deadLetterOverflow,
    pauseReason: _pauseReason,
    terminalAt: _terminalAt,
    terminalReason: _terminalReason,
    terminalStatus: _terminalStatus,
    ...rest
  } = operation;
  return {
    ...rest,
    attempts: 0,
    terminal: false,
    paused: false,
    pauseReason: '',
    nextAttemptAt: 0,
    lastBackoffMs: 0,
    lastError: '',
    lastErrorCode: '',
    updatedAt: new Date().toISOString(),
  };
}

async function retryDeadLetters() {
  return withOutboxLock(async () => {
    const outbox = await readOutbox();
    const deadLetters = await readDeadLetters();
    let restored = 0;
    const active = outbox.map((operation) => {
      if (!operation?.terminal) return operation;
      restored += 1;
      return operationForRetry(operation);
    });
    const remainingDeadLetters = [];
    for (const deadLetter of deadLetters) {
      const key = operationKey(deadLetter);
      const existingIndex = key
        ? active.findIndex((operation) => operationKey(operation) === key)
        : -1;
      if (existingIndex >= 0) {
        const current = active[existingIndex];
        const currentTs = Date.parse(String(current?.updatedAt || current?.createdAt || ''));
        const deadTs = Date.parse(
          String(deadLetter?.updatedAt || deadLetter?.terminalAt || deadLetter?.createdAt || ''),
        );
        const deadIsNewer =
          Number.isFinite(deadTs) && (!Number.isFinite(currentTs) || deadTs > currentTs);
        const merged = deadIsNewer
          ? coalesceOperation(current, deadLetter)
          : coalesceOperation(deadLetter, current);
        active[existingIndex] = operationForRetry(merged);
        restored += 1;
        continue;
      }
      if (active.length >= MAX_OUTBOX_ITEMS) {
        remainingDeadLetters.push(deadLetter);
        continue;
      }
      active.push(operationForRetry(deadLetter));
      restored += 1;
    }
    await writeOutbox(active);
    await writeDeadLetters(remainingDeadLetters);
    return {
      restored,
      remainingDeadLetters: remainingDeadLetters.length,
      queueCount: active.length,
      overflow: remainingDeadLetters.length > 0,
    };
  });
}

async function flushOutbox(force = false) {
  if (flushPromise) {
    // A non-forced run in flight still defers backed-off operations, so an explicit
    // retry has to wait for it and then start a genuine forced pass.
    if (!force || flushForced) return flushPromise;
    return flushPromise.catch(() => {}).then(() => flushOutbox(true));
  }
  const run = withOutboxLock(async (lockId) => {
    const outbox = await readOutbox();
    let deadLetters = await readDeadLetters();
    const settings = await getSettings();
    const remaining = [];
    let delivered = 0;
    let attempted = 0;
    let deferred = 0;
    let failed = 0;
    let paused = 0;
    let deadLettered = 0;
    let deadLetterOverflow = 0;
    const now = Date.now();
    const attemptedAt = new Date(now).toISOString();
    if (!settings.connectionToken) {
      const unresolved = outbox.length + deadLetters.length;
      await updateLastSync({
        state: 'disconnected',
        attemptedAt,
        delivered: 0,
        remaining: unresolved,
        deadLettered: deadLetters.length,
      });
      return {
        delivered: 0,
        remaining: unresolved,
        attempted: 0,
        deferred: outbox.length,
        connected: false,
        paused: outbox.filter((operation) => operation?.paused).length,
        deadLettered: deadLetters.length,
      };
    }
    // After one retryable failure the rest wait: each attempt can take the full API timeout
    // while holding the outbox lock that Save and status lookups also need.
    let unavailable = false;
    for (const operation of outbox) {
      if (operation?.terminal || operation?.paused) {
        remaining.push(operation);
        deferred += 1;
        if (operation.paused) paused += 1;
        continue;
      }
      if (unavailable || (!force && Number(operation.nextAttemptAt || 0) > now)) {
        remaining.push(operation);
        deferred += 1;
        continue;
      }
      attempted += 1;
      await renewStorageOutboxLock(lockId).catch(() => {});
      try {
        const body = await deliver(operation);
        delivered += 1;
        const deliveredKey = operationKey(operation);
        if (deliveredKey && deadLetters.length) {
          deadLetters = deadLetters.filter((item) => operationKey(item) !== deliveredKey);
        }
        const status = normalizeStatus(body);
        await cacheStatus(
          {
            canonicalUrl: operation.payload.canonicalUrl,
            fingerprint: operation.payload.detection.fingerprint,
            title: operation.payload.title,
            company: operation.payload.company,
            location: operation.payload.location,
          },
          status,
          { queued: false, offline: false, ...matchFields(body) },
        );
      } catch (error) {
        failed += 1;
        const attempts = Math.max(0, Number(operation.attempts || 0)) + 1;
        const retry = retryError(error);
        const disposition = retryDisposition(error, attempts);
        const failedOperation = {
          ...operation,
          attempts,
          updatedAt: attemptedAt,
          lastAttemptAt: attemptedAt,
          lastError: retry.message,
          lastErrorCode: retry.code,
        };
        if (disposition === 'authentication') {
          paused += 1;
          remaining.push({
            ...failedOperation,
            paused: true,
            pauseReason: 'authentication',
            nextAttemptAt: null,
            lastBackoffMs: 0,
          });
          continue;
        }
        if (disposition === 'terminal') {
          const terminalOperation = {
            ...failedOperation,
            terminal: true,
            terminalAt: attemptedAt,
            terminalStatus: Number(error?.status || 0),
            terminalReason:
              Number(error?.status || 0) >= 400 && Number(error?.status || 0) < 500
                ? 'permanent-response'
                : 'retry-exhausted',
            nextAttemptAt: null,
            lastBackoffMs: 0,
          };
          if (appendDeadLetter(deadLetters, terminalOperation)) {
            deadLettered += 1;
          } else {
            deadLetterOverflow += 1;
            remaining.push({ ...terminalOperation, deadLetterOverflow: true });
          }
          await cacheStatus(
            {
              canonicalUrl: operation.payload.canonicalUrl,
              fingerprint: operation.payload.detection.fingerprint,
              title: operation.payload.title,
              company: operation.payload.company,
              location: operation.payload.location,
            },
            operation.payload.status,
            { queued: false, failed: true },
          );
          continue;
        }
        const backoff = retryDelay(attempts);
        remaining.push({
          ...failedOperation,
          nextAttemptAt: now + backoff,
          lastBackoffMs: backoff,
        });
        unavailable = true;
      }
    }
    await writeDeadLetters(deadLetters);
    await writeOutbox(remaining);
    const unresolved = remaining.length + deadLetters.length;
    const state =
      deadLetters.length || deadLetterOverflow
        ? 'attention'
        : paused
          ? 'authentication'
          : remaining.length === 0
            ? 'ok'
            : failed
              ? delivered
                ? 'partial'
                : 'retrying'
              : 'deferred';
    await updateLastSync({
      state,
      attemptedAt,
      ...(delivered > 0 ? { succeededAt: new Date().toISOString() } : {}),
      delivered,
      remaining: unresolved,
      deadLettered: deadLetters.length + deadLetterOverflow,
    });
    return {
      delivered,
      remaining: unresolved,
      attempted,
      deferred,
      connected: true,
      paused,
      deadLettered: deadLetters.length + deadLetterOverflow,
      deadLetterOverflow,
    };
  });
  flushForced = force;
  flushPromise = run.finally(() => {
    flushPromise = null;
    flushForced = false;
  });
  return flushPromise;
}

async function getActiveTab() {
  const [tab] = await extensionApi.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && !String(tab.url || '').startsWith('chrome-extension://')) {
    return tab;
  }
  const allActive = await extensionApi.tabs.query({ active: true });
  const webTab = (Array.isArray(allActive) ? allActive : []).find((candidate) =>
    /^https?:\/\//i.test(String(candidate?.url || '')),
  );
  if (webTab?.id) return webTab;
  if (!tab?.id) throw new Error('No active browser tab is available.');
  return tab;
}

async function extractFromTab(tabId, href, frameId) {
  const target = { tabId };
  if (Number.isInteger(frameId)) target.frameIds = [frameId];
  const results = await extensionApi.scripting.executeScript({
    target,
    func: extractJobPage,
    args: [href || ''],
  });
  const job = results?.[0]?.result;
  if (!job?.canonicalUrl) throw new Error('This page could not be read as a job post.');
  if (!isValidatedJob(job))
    throw new Error('This page does not appear to contain a specific job post.');
  return job;
}

async function setBadge(tabId, status, options = {}) {
  if (!extensionApi.action || !tabId) return;
  const details = typeof options === 'boolean' ? { queued: options } : options || {};
  const state = details.queued
    ? 'queued'
    : details.failed
      ? 'failed'
      : details.connected === false
        ? 'disconnected'
        : details.offline
          ? 'offline'
          : status;
  const queueCount = Math.max(0, Number(details.queueCount || 0));
  const config = {
    applied: { text: '✓', color: '#138a5b', title: 'Applied — tracked in Linear Job' },
    saved: { text: 'S', color: '#4f46e5', title: 'Saved in Linear Job' },
    interviewing: { text: 'I', color: '#0e7490', title: 'Interviewing — tracked in Linear Job' },
    offer: { text: 'O', color: '#138a5b', title: 'Offer — tracked in Linear Job' },
    rejected: { text: 'R', color: '#64748b', title: 'Rejected — tracked in Linear Job' },
    withdrawn: { text: 'W', color: '#64748b', title: 'Withdrawn — tracked in Linear Job' },
    queued: {
      text: queueCount ? (queueCount > 99 ? '99+' : String(queueCount)) : '!',
      color: '#c66a13',
      title: queueCount
        ? `${queueCount} update${queueCount === 1 ? '' : 's'} queued — retrying automatically`
        : 'Update queued — retrying automatically',
    },
    failed: {
      text: '×',
      color: '#b42318',
      title: 'Sync needs attention — retry from Job Companion',
    },
    disconnected: { text: '!', color: '#64748b', title: 'Reconnect Linear Job to sync' },
    offline: { text: '↻', color: '#64748b', title: 'Offline — showing the latest cached status' },
    pending: { text: '…', color: '#7257d8', title: 'Application submission detected' },
    untracked: { text: '', color: '#4f46e5', title: 'Not tracked in Linear Job' },
  }[state] || { text: '', color: '#4f46e5', title: 'Job Companion' };
  const title = `${config.title}${details.tracking === true ? ' · completion detection on' : ''}`;
  await Promise.all([
    extensionApi.action.setBadgeText({ tabId, text: config.text }),
    extensionApi.action.setBadgeBackgroundColor({ tabId, color: config.color }),
    extensionApi.action.setTitle({ tabId, title }),
  ]).catch(() => {});
}

const trackedRefreshCache = new Map();
function supportsTrackedRefresh(job) {
  try {
    const url = new URL(job.canonicalUrl);
    return (
      url.protocol === 'https:' &&
      [
        'boards.greenhouse.io',
        'job-boards.greenhouse.io',
        'jobs.lever.co',
        'jobs.ashbyhq.com',
        'jobs.smartrecruiters.com',
      ].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

async function maybeRefreshTrackedJob(job, status, settings) {
  if (
    !settings.refreshTrackedJobs ||
    !settings.connectionToken ||
    status.offline ||
    !status.application?.id ||
    !supportsTrackedRefresh(job) ||
    !isValidatedJob(job)
  )
    return;
  const key = catalogMatchKey(job, settings);
  if (Date.now() - (trackedRefreshCache.get(key) || 0) < 10 * 60_000) return;
  if (await hasPendingWrite(job)) return;
  await apiRequest(
    '/applications/by-url',
    {
      method: 'PUT',
      body: applicationPayload(job, 'saved', 'tracked-page-refresh', uniqueId(), {
        refreshOnly: true,
      }),
    },
    settings,
  );
  if (!(await connectionIsCurrent(settings))) return;
  trackedRefreshCache.set(key, Date.now());
  if (trackedRefreshCache.size > 40)
    trackedRefreshCache.delete(trackedRefreshCache.keys().next().value);
}

async function inspectActiveTab() {
  const tab = await getActiveTab();
  const job = await extractFromTab(tab.id, tab.url);
  const status = await lookupStatus(job);
  await maybeRefreshTrackedJob(job, status, await getSettings()).catch(() => {});
  const outbox = await readOutbox();
  const tracking = await trackingEnabled([
    job.url || job.canonicalUrl,
    ...(job.embeddedAtsOrigins || []),
  ]);
  const settings = await getSettings();
  await setBadge(tab.id, status.status, {
    queued: status.queued,
    queueCount: outbox.length,
    offline: status.offline,
    connected: Boolean(settings.connectionToken),
    tracking,
  });
  return {
    job,
    status,
    outboxCount: outbox.length,
    tracking,
    tabId: tab.id,
    tabUrl: tab.url || '',
    canDisableTracking: true,
    capabilities: { disableTracking: true, diagnostics: true },
  };
}

async function getDiagnostics() {
  const cleanup = await cleanupStaleState();
  const [settings, outbox, deadLetters, cache, storedPending, storedSync, scripts] =
    await Promise.all([
      getSettings(),
      readOutbox(),
      readDeadLetters(),
      readStatusCache(),
      extensionApi.storage.local.get(PENDING_KEY),
      extensionApi.storage.local.get(SYNC_KEY),
      registeredTrackingScripts(),
    ]);
  const pending = isRecord(storedPending[PENDING_KEY]) ? storedPending[PENDING_KEY] : {};
  const sync = isRecord(storedSync[SYNC_KEY]) ? storedSync[SYNC_KEY] : {};
  const origins = [...new Set(scripts.flatMap((script) => originPatterns(script.matches || [])))];
  const tracking =
    origins.length && extensionApi.permissions?.contains
      ? Boolean(await extensionApi.permissions.contains({ origins }).catch(() => false))
      : false;
  const now = Date.now();
  const nextAttemptAt =
    outbox
      .filter((operation) => !operation?.paused && !operation?.terminal)
      .map((operation) => Number(operation.nextAttemptAt || 0))
      .filter((value) => value > now)
      .sort((left, right) => left - right)[0] || null;
  const oldestCreatedAt =
    outbox
      .map((operation) => isoTimestamp(operation.createdAt))
      .filter(Boolean)
      .sort()[0] || null;
  return {
    connected: Boolean(settings.connectionToken),
    tracking: { enabled: tracking, registrations: scripts.length, origins: origins.length },
    queue: {
      count: outbox.length,
      due: outbox.filter(
        (operation) =>
          !operation?.paused && !operation?.terminal && Number(operation.nextAttemptAt || 0) <= now,
      ).length,
      retrying: outbox.filter(
        (operation) =>
          !operation?.paused && !operation?.terminal && Number(operation.attempts || 0) > 0,
      ).length,
      paused: outbox.filter((operation) => operation?.paused).length,
      terminal: outbox.filter((operation) => operation?.terminal).length,
      nextAttemptAt,
      oldestCreatedAt,
    },
    deadLetter: {
      count: deadLetters.length,
      overflowed: outbox.filter((operation) => operation?.deadLetterOverflow).length,
      latestAt:
        deadLetters
          .map((operation) => isoTimestamp(operation.terminalAt))
          .filter(Boolean)
          .sort()
          .at(-1) || null,
    },
    cache: { entries: Object.keys(cache).length, expiredRemoved: cleanup.cacheRemoved },
    pending: { count: Object.keys(pending).length, expiredRemoved: cleanup.pendingRemoved },
    lastSync: {
      state: boundedText(sync.state, 24) || 'idle',
      attemptedAt: isoTimestamp(sync.attemptedAt),
      succeededAt: isoTimestamp(sync.succeededAt),
      delivered: Math.max(0, Number(sync.delivered || 0)),
      remaining: Math.max(0, Number(sync.remaining || 0)),
      deadLettered: Math.max(0, Number(sync.deadLettered || 0)),
    },
  };
}

async function probeApplicationFrames(tabId) {
  let probes;
  try {
    probes = await extensionApi.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: fillFormFromVault,
      args: [null],
    });
  } catch {
    probes = await extensionApi.scripting.executeScript({
      target: { tabId },
      func: fillFormFromVault,
      args: [null],
    });
  }
  return [
    ...new Set(
      (Array.isArray(probes) ? probes : [])
        .filter((result) => result?.result === true)
        .map((result) => (Number.isInteger(result.frameId) ? result.frameId : 0)),
    ),
  ];
}

async function buildAutofillVault(extra = {}) {
  const bootstrap = await fetchBootstrap();
  const profile = bootstrap.profile || {};
  if (!profile.fullName && !profile.email) {
    throw new Error('Your applicant vault is empty. Complete it in Linear Job first.');
  }
  const storedRules = await extensionApi.storage.local.get(CUSTOM_RULES_KEY);
  const customFieldRules = Array.isArray(storedRules?.[CUSTOM_RULES_KEY])
    ? storedRules[CUSTOM_RULES_KEY]
    : [];
  return { ...profile, answers: bootstrap.answers || [], customFieldRules, ...extra };
}

async function runAutofill(options = {}) {
  const tab = options.tabId ? { id: options.tabId } : await getActiveTab();
  const frameIds = await probeApplicationFrames(tab.id);
  if (!frameIds.length) throw new Error('No application form was found on this page.');
  const vault = await buildAutofillVault();
  const results = await extensionApi.scripting.executeScript({
    target: { tabId: tab.id, frameIds },
    func: fillFormFromVault,
    args: [vault],
  });
  return { count: results.reduce((total, result) => total + Number(result?.result || 0), 0) };
}

async function previewAutofill() {
  const tab = await getActiveTab();
  const frameIds = await probeApplicationFrames(tab.id);
  if (!frameIds.length) throw new Error('No application form was found on this page.');
  const vault = await buildAutofillVault({ dryRun: true, returnPreview: true });
  const results = await extensionApi.scripting.executeScript({
    target: { tabId: tab.id, frameIds },
    func: fillFormFromVault,
    args: [vault],
  });
  const preview = [];
  let provider = null;
  let support = null;
  for (const entry of Array.isArray(results) ? results : []) {
    const res = entry?.result;
    if (!isRecord(res) || !entry.documentId || !res.pageUrl) continue;
    if (!provider && res.provider) provider = res.provider;
    if (!support && res.support) support = res.support;
    if (!Array.isArray(res.preview)) continue;
    for (const field of res.preview) {
      preview.push({ ...field, documentId: entry.documentId, pageUrl: res.pageUrl });
    }
  }
  return { count: preview.length, provider, support, preview, tabId: tab.id, tabUrl: tab.url };
}

async function runSelectedAutofill({ tabId, tabUrl, fields }) {
  const tab = await getActiveTab();
  const changed = 'The application page changed. Open a new autofill preview.';
  if (tab.id !== tabId || tab.url !== tabUrl || !Array.isArray(fields) || !fields.length) {
    throw new Error(changed);
  }
  const documents = new Map();
  for (const { documentId, pageUrl, key } of fields) {
    if (!documentId || !pageUrl || !key) throw new Error(changed);
    if (!documents.has(documentId)) documents.set(documentId, { pageUrl, keys: [] });
    const document = documents.get(documentId);
    if (document.pageUrl !== pageUrl) throw new Error(changed);
    document.keys.push(key);
  }
  const vault = await buildAutofillVault();
  const active = await getActiveTab();
  if (active.id !== tabId || active.url !== tabUrl) throw new Error(changed);
  const results = await Promise.allSettled(
    [...documents].map(async ([documentId, { pageUrl, keys }]) => {
      const [entry] = await extensionApi.scripting.executeScript({
        target: { tabId, documentIds: [documentId] },
        func: fillFormFromVault,
        args: [{ ...vault, expectedPageUrl: pageUrl, selectedFieldKeys: keys }],
      });
      if (typeof entry?.result !== 'number' || entry.result < 0) throw new Error(changed);
      return entry.result;
    }),
  );
  let count = 0;
  let skipped = false;
  for (const result of results) {
    if (result.status === 'fulfilled') count += result.value;
    else skipped = true;
  }
  if (!count && skipped) throw new Error(changed);
  return { count, skipped };
}

async function runUndoAutofill() {
  const tab = await getActiveTab();
  let results = [];
  try {
    results = await extensionApi.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: undoLastAutofill,
    });
  } catch {
    results = await extensionApi.scripting.executeScript({
      target: { tabId: tab.id },
      func: undoLastAutofill,
    });
  }
  const restored = (Array.isArray(results) ? results : []).reduce(
    (sum, item) => sum + Number(item?.result || 0),
    0,
  );
  return { restored };
}

function originPattern(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return `${url.origin}/*`;
  } catch {
    return '';
  }
}

function originPatterns(rawUrls) {
  return [
    ...new Set((Array.isArray(rawUrls) ? rawUrls : [rawUrls]).map(originPattern).filter(Boolean)),
  ].sort();
}

function trackingScriptId(rawUrls) {
  return `${TRACKING_SCRIPT_PREFIX}${shortHash(originPatterns(rawUrls).join('|'))}`;
}

async function registeredTrackingScripts() {
  if (!extensionApi.scripting?.getRegisteredContentScripts) return [];
  try {
    const scripts = await extensionApi.scripting.getRegisteredContentScripts();
    return (Array.isArray(scripts) ? scripts : []).filter((script) =>
      String(script?.id || '').startsWith(TRACKING_SCRIPT_PREFIX),
    );
  } catch {
    return [];
  }
}

async function registerTrackingPatterns(patterns, preferredId = '') {
  const normalized = originPatterns(patterns);
  if (!normalized.length) return null;
  const id = preferredId || trackingScriptId(normalized);
  await extensionApi.scripting.unregisterContentScripts({ ids: [id] }).catch(() => {});
  const registration = {
    id,
    matches: normalized,
    js: ['watcher.js', 'job-overlay.js'],
    runAt: 'document_idle',
    allFrames: true,
  };
  try {
    await extensionApi.scripting.registerContentScripts([
      { ...registration, persistAcrossSessions: true },
    ]);
  } catch {
    await extensionApi.scripting.registerContentScripts([registration]);
  }
  return { id, patterns: normalized };
}

async function trackingEnabled(rawUrls) {
  const patterns = originPatterns(rawUrls);
  if (!patterns.length) return false;
  const hasPermission = await extensionApi.permissions.contains({ origins: patterns });
  if (!hasPermission) return false;
  const scripts = await registeredTrackingScripts();
  return patterns.every((pattern) =>
    scripts.some((script) => originPatterns(script.matches || []).includes(pattern)),
  );
}

async function enableTracking(rawUrls) {
  const patterns = originPatterns(rawUrls);
  if (!patterns.length) throw new Error('Tracking is available only on HTTP and HTTPS pages.');
  if (!(await extensionApi.permissions.contains({ origins: patterns }))) {
    throw new Error('Allow access to this site from the popup before enabling detection.');
  }
  await registerTrackingPatterns(patterns);
  const tab = await getActiveTab().catch(() => null);
  if (tab?.id && patterns.includes(originPattern(tab.url))) {
    await extensionApi.scripting
      .executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['watcher.js', 'job-overlay.js'],
      })
      .catch(() => {});
  }
  return { tracking: true, patterns };
}

function teardownInjectedWatcher() {
  try {
    globalThis.__linearJobOverlayController?.teardown?.();
  } catch {
    // Ignore overlay teardown errors.
  }
  return Boolean(globalThis.__linearJobWatcherController?.teardown?.());
}

async function teardownTrackingInTab(tabId) {
  if (!tabId) return 0;
  let results;
  try {
    results = await extensionApi.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: teardownInjectedWatcher,
    });
  } catch {
    results = await extensionApi.scripting
      .executeScript({
        target: { tabId },
        func: teardownInjectedWatcher,
      })
      .catch(() => []);
  }
  return (Array.isArray(results) ? results : []).filter((result) => result?.result === true).length;
}

async function disableTracking(rawUrls) {
  const explicitUrls = Array.isArray(rawUrls) ? rawUrls : [rawUrls];
  const tab = await getActiveTab().catch(() => null);
  const job = tab?.id ? await extractFromTab(tab.id, tab.url).catch(() => null) : null;
  const requestedPatterns = originPatterns([
    ...explicitUrls,
    tab?.url,
    job?.url,
    job?.canonicalUrl,
    ...(Array.isArray(job?.embeddedAtsOrigins) ? job.embeddedAtsOrigins : []),
  ]);
  if (!requestedPatterns.length)
    throw new Error('Tracking can be disabled only on HTTP and HTTPS pages.');
  const matchingTabs = await extensionApi.tabs.query({ url: requestedPatterns }).catch(() => []);
  if (
    tab?.id &&
    requestedPatterns.includes(originPattern(tab.url)) &&
    !matchingTabs.some((item) => item.id === tab.id)
  ) {
    matchingTabs.push(tab);
  }
  const stoppedFrames = (
    await Promise.all(
      [...new Set(matchingTabs.map((item) => item?.id).filter(Boolean))].map(teardownTrackingInTab),
    )
  ).reduce((total, count) => total + count, 0);
  const requested = new Set(requestedPatterns);
  const scripts = await registeredTrackingScripts();
  const affected = new Set();
  let unregistered = 0;
  for (const script of scripts) {
    const matches = originPatterns(script.matches || []);
    const removed = matches.filter((pattern) => requested.has(pattern));
    if (!removed.length) continue;
    removed.forEach((pattern) => affected.add(pattern));
    const remaining = matches.filter((pattern) => !requested.has(pattern));
    await extensionApi.scripting.unregisterContentScripts({ ids: [script.id] });
    unregistered += 1;
    if (remaining.length) await registerTrackingPatterns(remaining);
  }
  const patterns = [...affected].sort();
  const permissionsRemoved =
    patterns.length && extensionApi.permissions?.remove
      ? Boolean(await extensionApi.permissions.remove({ origins: patterns }))
      : false;
  return {
    tracking: false,
    patterns,
    requestedPatterns,
    unregistered,
    permissionsRemoved,
    stoppedFrames,
  };
}

async function upsertFromPopup(job, status, evidence = 'manual', targetTabId = 0, options = {}) {
  if (!isValidatedJob(job)) {
    throw new ExtensionStateError(
      'This page does not appear to contain a specific job post.',
      'not_a_job',
      400,
    );
  }
  const connection = await getSettings();
  const operation = await enqueue(job, status, evidence, connection, options);
  const activityJob = {
    fingerprint: operation.payload.detection?.fingerprint,
    canonicalUrl: operation.payload.canonicalUrl,
    title: operation.payload.title,
    company: operation.payload.company,
  };
  // An undo from the popup toast also withdraws the stage it reverts, so the
  // weekly goal never counts an application the user took back.
  const activityAt = await withOutboxLock(async () => {
    await requireCurrentConnection(connection);
    if (options.forgetStatus && options.forgetStatus !== status && options.forgetAt) {
      await forgetActivity(activityJob, options.forgetStatus, options.forgetAt).catch(() => {});
    }
    return options.refreshOnly ? '' : recordActivity(activityJob, status).catch(() => '');
  });
  await flushOutbox(false);
  const [outbox, deadLetters, settings] = await Promise.all([
    readOutbox(),
    readDeadLetters(),
    getSettings(),
  ]);
  const tab = targetTabId ? { id: targetTabId } : await getActiveTab().catch(() => null);
  const cached = await cachedStatus({
    canonicalUrl: operation.payload.canonicalUrl,
    fingerprint: operation.payload.detection.fingerprint,
  });
  await requireCurrentConnection(connection);
  const operationQueued = outbox.some((item) => item.id === operation.id);
  const terminalOperation =
    deadLetters.find((item) => operationKey(item) === operationKey(operation)) ||
    outbox.find((item) => item.id === operation.id && item.terminal);
  if (tab?.id) {
    await setBadge(tab.id, cached.status, {
      queued: operationQueued,
      queueCount: outbox.length,
      offline: cached.offline,
      connected: Boolean(settings.connectionToken),
      failed: Boolean(terminalOperation),
    });
  }
  if (terminalOperation) {
    throw new ExtensionStateError(
      'Linear Job rejected this update. It was kept for retry and was not discarded.',
      'sync_terminal',
      Number(terminalOperation.terminalStatus || 0),
    );
  }
  return {
    status: cached.status,
    queued: operationQueued,
    outboxCount: outbox.length,
    // Set only when this change added a weekly-goal entry; Undo removes exactly that one.
    ...(activityAt ? { activityAt } : {}),
    ...matchFields(cached),
  };
}

function pendingSubmissionKey(tabId, frameId) {
  return `${tabId}:${frameId}`;
}

async function storePendingSubmission(tabId, frameId, job, signal) {
  return withPendingSubmissionLock(async () => {
    const stored = await extensionApi.storage.local.get(PENDING_KEY);
    const pending = isRecord(stored[PENDING_KEY]) ? stored[PENDING_KEY] : {};
    pending[pendingSubmissionKey(tabId, frameId)] = { job, signal, submittedAt: Date.now() };
    await extensionApi.storage.local.set({ [PENDING_KEY]: pending });
  });
}

async function resolveSubmission(tabId, frameId, successCandidate, pageUrl = '') {
  const claimed = await withPendingSubmissionLock(async () => {
    await cleanupStaleState();
    const stored = await extensionApi.storage.local.get(PENDING_KEY);
    const pending = isRecord(stored[PENDING_KEY]) ? stored[PENDING_KEY] : {};
    let key = pendingSubmissionKey(tabId, frameId);
    let record = pending[key];
    if (!record && successCandidate) {
      const candidates = Object.entries(pending)
        .filter(
          ([candidateKey, candidate]) =>
            candidateKey.startsWith(`${tabId}:`) &&
            Date.now() - Number(candidate.submittedAt || 0) <= PENDING_TTL_MS,
        )
        .sort((a, b) => Number(b[1].submittedAt || 0) - Number(a[1].submittedAt || 0));
      if (candidates.length > 0) {
        [key, record] = candidates[0];
      }
    }
    if (!record || Date.now() - Number(record.submittedAt || 0) > PENDING_TTL_MS) {
      return { outcome: { detected: false } };
    }
    if (!successCandidate) return { outcome: { detected: true, applied: false } };
    const submittedUrl = record.signal?.url || record.job?.canonicalUrl || record.job?.url || '';
    if (!successOriginAllowed(submittedUrl, pageUrl)) {
      return { outcome: { detected: true, applied: false, rejectedOrigin: true } };
    }
    delete pending[key];
    await extensionApi.storage.local.set({ [PENDING_KEY]: pending });
    return { record };
  });
  if (claimed.outcome) return claimed.outcome;
  const result = await upsertFromPopup(
    claimed.record.job,
    'applied',
    'success-page-after-submit',
    tabId,
  );
  return { detected: true, applied: true, ...result };
}

async function handleWatcher(message, sender) {
  const tabId = sender.tab?.id;
  if (!tabId) return { ok: false };
  // The AI Apply run reports its own outcome; the watcher must not double-record it.
  if (aiApplyRunner.isRunnerTab(tabId)) return { ok: true, detected: false, aiApply: true };
  const frameId = Number.isInteger(sender.frameId) ? sender.frameId : 0;
  if (message.action === 'watcher:submission') {
    if (!message.likelyApplication) return { ok: true, detected: false };
    const job = await extractFromTab(tabId, message.url, frameId).catch(() => null);
    if (!job) return { ok: true, detected: false };
    const sanitizedJob = { ...job, url: canonicalizeJobUrl(job.canonicalUrl || job.url) };
    await storePendingSubmission(tabId, frameId, sanitizedJob, {
      ...message,
      url: sanitizedJob.url,
    });
    await setBadge(tabId, 'pending');
    return { ok: true, detected: true };
  }
  const pageUrl = message.url || sender.tab?.url || '';
  const result = await resolveSubmission(
    tabId,
    frameId,
    Boolean(message.successCandidate),
    pageUrl,
  );
  if (result.applied) return { ok: true, ...result };
  return { ok: true, ...result };
}

const NOTES_TAGS_KEY = 'linearJobNotesTags';
const CUSTOM_RULES_KEY = 'linearJobCustomRules';
const REMINDERS_KEY = 'linearJobReminders';
const REMINDER_ALARM_PREFIX = 'linear-job-reminder-';

async function readNotesTags() {
  const stored = await extensionApi.storage.local.get(NOTES_TAGS_KEY);
  return isRecord(stored?.[NOTES_TAGS_KEY]) ? stored[NOTES_TAGS_KEY] : {};
}

async function getJobNotesTags(key) {
  if (!key) return { notes: '', tags: [] };
  const all = await readNotesTags();
  const entry = all[key];
  if (!isRecord(entry)) return { notes: '', tags: [] };
  return {
    notes: boundedText(entry.notes, 5000),
    tags: boundedStringList(entry.tags, 16, 40),
  };
}

async function saveJobNotesTags(key, notes, tags) {
  if (!key) return { ok: false };
  const all = await readNotesTags();
  all[key] = {
    notes: boundedText(notes, 5000),
    tags: boundedStringList(tags, 16, 40),
    updatedAt: new Date().toISOString(),
  };
  await extensionApi.storage.local.set({ [NOTES_TAGS_KEY]: all });
  return { ok: true, notes: all[key].notes, tags: all[key].tags };
}

async function getCustomFieldRules() {
  const stored = await extensionApi.storage.local.get(CUSTOM_RULES_KEY);
  return Array.isArray(stored?.[CUSTOM_RULES_KEY]) ? stored[CUSTOM_RULES_KEY] : [];
}

// Local, per-browser activity log behind the popup's weekly goal and streak.
// Entries hold a date, status, and the role's title/company; never page content or form values.
async function forgetActivity(job, status, at) {
  const key = boundedText(job?.fingerprint || job?.canonicalUrl || job?.key || '', 300);
  if (!key || !at || !ACTIVITY_STATUSES.has(status)) return;
  const stored = await extensionApi.storage.local.get(ACTIVITY_KEY);
  const entries = Array.isArray(stored?.[ACTIVITY_KEY]) ? stored[ACTIVITY_KEY] : [];
  const index = entries.findLastIndex(
    (entry) => isRecord(entry) && entry.key === key && entry.status === status && entry.at === at,
  );
  if (index < 0) return;
  entries.splice(index, 1);
  await extensionApi.storage.local.set({ [ACTIVITY_KEY]: entries });
}

async function recordActivity(job, status, now = Date.now()) {
  if (!ACTIVITY_STATUSES.has(status)) return;
  const key = boundedText(job?.fingerprint || job?.canonicalUrl || job?.key || '', 300);
  if (!key) return;
  const stored = await extensionApi.storage.local.get(ACTIVITY_KEY);
  const entries = Array.isArray(stored?.[ACTIVITY_KEY]) ? stored[ACTIVITY_KEY] : [];
  const fresh = entries.filter(
    (entry) => isRecord(entry) && now - Date.parse(entry.at || '') <= ACTIVITY_TTL_MS,
  );
  if (fresh.some((entry) => entry.key === key && entry.status === status)) return '';
  const at = new Date(now).toISOString();
  fresh.push({
    at,
    status,
    key,
    title: boundedText(job?.title, 120),
    company: boundedText(job?.company, 120),
  });
  await extensionApi.storage.local.set({ [ACTIVITY_KEY]: fresh.slice(-MAX_ACTIVITY_ENTRIES) });
  return at;
}

const aiApplyRunner = createAiApplyRunner({
  extensionApi,
  getSettings,
  getCustomFieldRules: () => getCustomFieldRules(),
  onSubmitted: (run) =>
    recordActivity(
      { key: `ai-apply:${run.runId}`, title: run.title, company: run.company },
      'applied',
    ),
});

async function saveCustomFieldRule(rule) {
  if (!rule?.selector || !rule?.role)
    throw new Error('Selector and role are required for custom rule.');
  const rules = await getCustomFieldRules();
  const newRule = {
    id: rule.id || uniqueId(),
    selector: boundedText(rule.selector, 160),
    role: boundedText(rule.role, 60),
    strategy: boundedText(rule.strategy || 'text', 20),
    label: boundedText(rule.label || rule.role, 80),
    host: boundedText(rule.host || '', 120),
    createdAt: new Date().toISOString(),
  };
  const filtered = rules.filter(
    (r) =>
      r.id !== newRule.id &&
      !(r.selector === newRule.selector && String(r.host || '') === newRule.host),
  );
  filtered.push(newRule);
  await extensionApi.storage.local.set({ [CUSTOM_RULES_KEY]: filtered.slice(-50) });
  return { ok: true, rule: newRule };
}

async function deleteCustomFieldRule(ruleId) {
  const rules = await getCustomFieldRules();
  const filtered = rules.filter((r) => r.id !== ruleId);
  await extensionApi.storage.local.set({ [CUSTOM_RULES_KEY]: filtered });
  return { ok: true };
}

async function setFollowUpReminder(job, targetDate) {
  const targetMs = Date.parse(targetDate);
  if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
    throw new Error('Please select a future reminder date.');
  }
  const key = job.fingerprint || shortHash(job.canonicalUrl || job.url);
  const stored = await extensionApi.storage.local.get(REMINDERS_KEY);
  const reminders = isRecord(stored?.[REMINDERS_KEY]) ? stored[REMINDERS_KEY] : {};
  reminders[key] = {
    fingerprint: key,
    title: boundedText(job.title, 160),
    company: boundedText(job.company, 160),
    canonicalUrl: job.canonicalUrl || job.url,
    targetDate: new Date(targetMs).toISOString(),
    createdAt: new Date().toISOString(),
  };
  await extensionApi.storage.local.set({ [REMINDERS_KEY]: reminders });
  if (extensionApi.alarms?.create) {
    extensionApi.alarms.create(`${REMINDER_ALARM_PREFIX}${key}`, { when: targetMs });
  }
  return { ok: true, reminder: reminders[key] };
}

async function clearFollowUpReminder(job) {
  const key = job.fingerprint || shortHash(job.canonicalUrl || job.url);
  const stored = await extensionApi.storage.local.get(REMINDERS_KEY);
  const reminders = isRecord(stored?.[REMINDERS_KEY]) ? stored[REMINDERS_KEY] : {};
  delete reminders[key];
  await extensionApi.storage.local.set({ [REMINDERS_KEY]: reminders });
  if (extensionApi.alarms?.clear) {
    extensionApi.alarms.clear(`${REMINDER_ALARM_PREFIX}${key}`);
  }
  return { ok: true };
}

async function checkDuplicateJob(candidate) {
  if (!candidate?.title || !candidate?.company) return { duplicate: false };
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const targetTitle = norm(candidate.title);
  const targetCompany = norm(candidate.company);
  const targetUrl = canonicalizeJobUrl(candidate.canonicalUrl || candidate.url || '');
  if (!targetTitle || !targetCompany) return { duplicate: false };

  const cache = await readStatusCache();
  for (const entry of Object.values(cache)) {
    if (!isRecord(entry)) continue;
    const entryUrl = canonicalizeJobUrl(entry.canonicalUrl || '');
    if (entryUrl && entryUrl === targetUrl) continue;
    const entryTitle = norm(entry.title);
    const entryCompany = norm(entry.company);
    if (
      entryCompany &&
      (entryCompany === targetCompany ||
        entryCompany.includes(targetCompany) ||
        targetCompany.includes(entryCompany))
    ) {
      if (
        entryTitle &&
        (entryTitle === targetTitle ||
          entryTitle.includes(targetTitle) ||
          targetTitle.includes(entryTitle))
      ) {
        return {
          duplicate: true,
          existingJob: {
            title: entry.title,
            company: entry.company,
            status: entry.status,
            canonicalUrl: entry.canonicalUrl,
            updatedAt: entry.updatedAt,
          },
        };
      }
    }
  }
  return { duplicate: false };
}

async function getOutboxDetails() {
  const outbox = await readOutbox();
  return outbox.map((op) => ({
    id: op.id,
    kind: op.kind,
    clientEventId: op.payload?.clientEventId,
    url: op.payload?.canonicalUrl || op.payload?.url,
    title: op.payload?.title,
    company: op.payload?.company,
    status: op.payload?.status,
    attempts: op.attempts || 0,
    nextAttemptAt: op.nextAttemptAt ? new Date(op.nextAttemptAt).toISOString() : null,
    lastError: op.lastError || null,
    createdAt: isoTimestamp(op.createdAt),
    terminal: Boolean(op.terminal),
  }));
}

async function deleteOutboxItem(id) {
  if (!id) return { ok: false };
  return withOutboxLock(async () => {
    const outbox = await readOutbox();
    const next = outbox.filter((op) => op.id !== id);
    await writeOutbox(next);
    return { ok: true, remaining: next.length };
  });
}

async function retryOutboxItem(id) {
  if (!id) return { ok: false };
  return withOutboxLock(async () => {
    const outbox = await readOutbox();
    const item = outbox.find((op) => op.id === id);
    if (!item) return { ok: false, error: 'Item not found in outbox.' };
    item.attempts = 0;
    item.nextAttemptAt = 0;
    item.terminal = false;
    item.paused = false;
    delete item.lastError;
    await writeOutbox(outbox);
    flushOutbox(true).catch(() => {});
    return { ok: true };
  });
}

function escapeCsvField(value) {
  const text = String(value ?? '');
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

function normalizeExportTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  return isoTimestamp(value);
}

async function exportApplicationData() {
  const stored = await extensionApi.storage.local.get([
    STATUS_KEY,
    OUTBOX_KEY,
    NOTES_TAGS_KEY,
    'linearJobRecentJobsV1',
  ]);
  const cache = isRecord(stored[STATUS_KEY]) ? stored[STATUS_KEY] : {};
  const outbox = Array.isArray(stored[OUTBOX_KEY]) ? stored[OUTBOX_KEY] : [];
  const notesTags = isRecord(stored[NOTES_TAGS_KEY]) ? stored[NOTES_TAGS_KEY] : {};
  const recent = Array.isArray(stored.linearJobRecentJobsV1) ? stored.linearJobRecentJobsV1 : [];
  const entriesMap = new Map();

  for (const item of recent) {
    const rawUrl = item?.canonicalUrl || item?.url;
    if (!rawUrl) continue;
    const url = canonicalizeJobUrl(rawUrl) || String(rawUrl);
    entriesMap.set(url, {
      title: item.title || '',
      company: item.company || '',
      location: item.location || '',
      status: item.status && item.status !== 'untracked' ? item.status : 'saved',
      url,
      fingerprint: item.fingerprint || '',
      updatedAt:
        normalizeExportTimestamp(item.savedAt ?? item.visitedAt) || new Date().toISOString(),
    });
  }

  for (const op of outbox) {
    const payload = isRecord(op?.payload) ? op.payload : {};
    const rawUrl = payload.canonicalUrl || payload.url;
    if (!rawUrl) continue;
    const url = canonicalizeJobUrl(rawUrl) || String(rawUrl);
    const existing = entriesMap.get(url) || {};
    entriesMap.set(url, {
      title: payload.title || existing.title || '',
      company: payload.company || existing.company || '',
      location: payload.location || existing.location || '',
      status: payload.status || existing.status || 'saved',
      url,
      fingerprint: payload.detection?.fingerprint || existing.fingerprint || '',
      updatedAt:
        normalizeExportTimestamp(op.updatedAt ?? op.createdAt) ||
        existing.updatedAt ||
        new Date().toISOString(),
    });
  }

  for (const [, entry] of Object.entries(cache)) {
    if (!isRecord(entry) || !entry.canonicalUrl) continue;
    const url = canonicalizeJobUrl(entry.canonicalUrl) || String(entry.canonicalUrl);
    const existing = entriesMap.get(url) || {};
    entriesMap.set(url, {
      title: entry.title || existing.title || '',
      company: entry.company || existing.company || '',
      location: entry.location || existing.location || '',
      status: entry.status || existing.status || 'saved',
      url,
      fingerprint: entry.fingerprint || existing.fingerprint || '',
      updatedAt:
        normalizeExportTimestamp(entry.updatedAt) || existing.updatedAt || new Date().toISOString(),
    });
  }

  const result = [];
  for (const [url, item] of entriesMap.entries()) {
    const meta =
      notesTags[url] ||
      (item.fingerprint && notesTags[item.fingerprint]) ||
      notesTags[shortHash(url)] ||
      {};
    const { fingerprint: _fingerprint, ...exportItem } = item;
    result.push({
      ...exportItem,
      notes: meta.notes || '',
      tags: Array.isArray(meta.tags) ? meta.tags.join(', ') : '',
    });
  }
  const csvColumns = [
    'title',
    'company',
    'location',
    'status',
    'url',
    'updatedAt',
    'tags',
    'notes',
  ];
  const csvRows = [
    csvColumns.join(','),
    ...result.map((row) => csvColumns.map((col) => escapeCsvField(row[col])).join(',')),
  ];
  return {
    applications: result,
    count: result.length,
    csv: csvRows.join('\r\n'),
    json: JSON.stringify(result, null, 2),
  };
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function parseContentDispositionFilename(header, fallback = 'Resume.pdf') {
  const raw = String(header || '');
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(raw);
  if (star) {
    try {
      const clean = decodeURIComponent(star[1].trim()).replace(/["\\/:*?<>|]+/g, '_');
      if (clean) return boundedText(clean, 140);
    } catch {
      // Fall through.
    }
  }
  const plain = /filename\s*=\s*("([^"]+)"|[^;]+)/i.exec(raw);
  const picked = plain
    ? String(plain[2] || plain[1] || '')
        .trim()
        .replace(/["\\/:*?<>|]+/g, '_')
    : '';
  return boundedText(picked, 140) || fallback;
}

async function readBootstrapCache() {
  if (!(await getSettings()).connectionToken) return null;
  const stored = await extensionApi.storage.local.get(BOOTSTRAP_CACHE_KEY);
  return isRecord(stored?.[BOOTSTRAP_CACHE_KEY]) ? stored[BOOTSTRAP_CACHE_KEY] : null;
}

async function cacheBootstrapSummary(body) {
  if (!isRecord(body)) return null;
  const profile = isRecord(body.profile) ? body.profile : {};
  const rawSummary = isRecord(body.profileSummary) ? body.profileSummary : {};
  const prefs = isRecord(body.preferences) ? body.preferences : {};
  const rawSkillsSource =
    Array.isArray(profile.skills) && profile.skills.length
      ? profile.skills
      : Array.isArray(rawSummary.skills) && rawSummary.skills.length
        ? rawSummary.skills
        : typeof profile.skills === 'string'
          ? profile.skills.split(/[,;\n]+/)
          : [];
  const skills = boundedStringList(rawSkillsSource, 60, 60);
  const resolvedRequiresSponsorship =
    typeof profile.requiresSponsorship === 'boolean'
      ? profile.requiresSponsorship
      : typeof profile.needsSponsorship === 'boolean'
        ? profile.needsSponsorship
        : typeof rawSummary.requiresSponsorship === 'boolean'
          ? rawSummary.requiresSponsorship
          : typeof prefs.requiresSponsorship === 'boolean'
            ? prefs.requiresSponsorship
            : null;
  const inboxSummary = isRecord(body.inboxSummary) ? body.inboxSummary : {};
  const summary = {
    updatedAt: new Date().toISOString(),
    activeResumeId: boundedText(body.activeResumeId, 80),
    activeResumeVariantId: boundedText(body.activeResumeVariantId, 80),
    applyInboxAddress: boundedText(
      body.applyInboxAddress || inboxSummary.address || profile.applyInboxAddress,
      180,
    ),
    unreadMailCount: Math.max(0, Number(body.unreadMailCount ?? inboxSummary.unreadCount ?? 0)),
    applicationCounts: isRecord(body.applicationCounts)
      ? body.applicationCounts
      : isRecord(body.pipelineCounts)
        ? body.pipelineCounts
        : {},
    preferences: prefs,
    profileSummary: {
      fullName: boundedText(profile.fullName || rawSummary.fullName, 140),
      email: boundedText(profile.email || rawSummary.email, 160),
      location: boundedText(profile.location || profile.city || rawSummary.location, 140),
      currentTitle: boundedText(
        profile.currentTitle || profile.headline || rawSummary.headline,
        160,
      ),
      workAuthorization: boundedText(profile.workAuthorization, 120),
      requiresSponsorship: resolvedRequiresSponsorship,
      skills,
    },
    answers: Array.isArray(body.answers)
      ? body.answers.slice(0, 80).map((item) => ({
          id: boundedText(item?.id, 80),
          question: boundedText(item?.question, 2000),
          answer: boundedText(item?.answer, 2500),
          category: boundedText(item?.category, 60),
        }))
      : [],
  };
  await extensionApi.storage.local.set({ [BOOTSTRAP_CACHE_KEY]: summary });
  return summary;
}

async function getCompanionBootstrap({ refresh = false } = {}) {
  const settings = await getSettings();
  if (!settings.connectionToken) return { connected: false };
  if (!refresh) {
    const cached = await readBootstrapCache();
    if (!(await connectionIsCurrent(settings))) {
      throw new Error('The connection changed while loading the profile. Refresh and try again.');
    }
    if (cached && Date.now() - Date.parse(cached.updatedAt || '') < 60_000) {
      return { connected: true, ...cached };
    }
  }
  try {
    const live = await fetchBootstrap(settings);
    const summary = await withOutboxLock(async () => {
      if (!(await connectionIsCurrent(settings))) {
        throw new Error('The connection changed while loading the profile. Refresh and try again.');
      }
      return cacheBootstrapSummary(live);
    });
    return { connected: true, ...(summary || {}) };
  } catch (error) {
    if (!(await connectionIsCurrent(settings))) throw error;
    const cached = await readBootstrapCache();
    if (cached) return { connected: true, offline: true, ...cached, error: error?.message || '' };
    throw error;
  }
}

async function listResumes() {
  const data = await apiRequest('/resumes');
  const items = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.resumes)
      ? data.resumes
      : [];
  const activeResumeId = boundedText(data?.activeResumeId, 80);
  const activeResumeVariantId = boundedText(data?.activeResumeVariantId, 80);
  return { items, activeResumeId, activeResumeVariantId };
}

async function recommendResumesForJob(job = {}) {
  if (!isRecord(job))
    return { recommendedResumeId: '', recommendedRoleName: '', recommendations: [] };
  const skills = Array.isArray(job?.insights?.skills)
    ? job.insights.skills
        .slice(0, 25)
        .map((s) => boundedText(s, 60))
        .filter(Boolean)
    : [];
  const data = await apiRequest('/resumes/recommend', {
    method: 'POST',
    body: {
      title: boundedText(job.title, 300),
      company: boundedText(job.company, 300),
      description: boundedText(job.description, 15000),
      ...(skills.length ? { skills } : {}),
    },
  });
  return {
    recommendedResumeId: boundedText(data?.recommendedResumeId, 80),
    recommendedRoleName: boundedText(data?.recommendedRoleName, 80),
    recommendations: Array.isArray(data?.recommendations) ? data.recommendations : [],
  };
}

async function importAndAiApply(job, options = {}) {
  if (!isValidatedJob(job)) {
    throw new ExtensionStateError(
      'This page does not appear to contain a specific job post.',
      'not_a_job',
      400,
    );
  }
  const clientEventId = uniqueId();
  const payload = applicationPayload(job, 'saved', 'popup-ai-apply', clientEventId, options);
  const data = await apiRequest('/ai-apply/import-and-queue', {
    method: 'POST',
    headers: { 'Idempotency-Key': clientEventId },
    body: payload,
  });
  const savedStatus = validLifecycleStatus(data?.status || data?.application?.status) || 'saved';
  await cacheStatus(
    {
      canonicalUrl: payload.canonicalUrl,
      fingerprint: payload.detection?.fingerprint,
      title: payload.title,
      company: payload.company,
      location: payload.location,
    },
    savedStatus,
    {
      queued: false,
      applicationId: boundedText(data?.application?.id, 80),
      ...(typeof data?.matchScore === 'number' ? { matchScore: data.matchScore } : {}),
      ...(data?.matchVerdict ? { matchVerdict: boundedText(data.matchVerdict, 60) } : {}),
    },
  ).catch(() => {});
  await recordActivity(
    {
      fingerprint: payload.detection?.fingerprint,
      canonicalUrl: payload.canonicalUrl,
      title: payload.title,
      company: payload.company,
    },
    'saved',
  ).catch(() => {});
  const runnerState = await aiApplyRunner.getState({ refresh: true }).catch(() => null);
  let runnerStarted = false;
  if (data?.queued && runnerState?.runnerEnabled) {
    await aiApplyRunner.runNow().catch(() => {});
    runnerStarted = true;
  }
  return {
    ...data,
    status: {
      status: savedStatus,
      queued: false,
      applicationId: boundedText(data?.application?.id, 80),
      ...(typeof data?.matchScore === 'number' ? { matchScore: data.matchScore } : {}),
      ...(data?.matchVerdict ? { matchVerdict: boundedText(data.matchVerdict, 60) } : {}),
    },
    runnerEnabled: Boolean(runnerState?.runnerEnabled),
    runnerStarted,
  };
}

async function setActiveResume(resumeId, variantId = '') {
  const raw = boundedText(resumeId, 170);
  if (!raw) throw new Error('Select a résumé variant first.');
  const [parsedResumeId, parsedVariantId] = raw.includes('::')
    ? raw.split('::', 2)
    : [raw, variantId];
  const id = boundedText(parsedResumeId, 80);
  const vId = boundedText(parsedVariantId || variantId, 80);
  const settings = await getSettings();
  const data = await apiRequest(
    '/resumes/active',
    {
      method: 'PUT',
      body: { resumeId: id, ...(vId ? { variantId: vId } : {}) },
    },
    settings,
  );
  await withOutboxLock(async () => {
    if (!(await connectionIsCurrent(settings))) {
      throw new Error('The connection changed while selecting the résumé. Refresh and try again.');
    }
    jobFitResumeVersion += 1;
    jobFitCache.clear();
    const cached = await readBootstrapCache();
    if (cached) {
      await extensionApi.storage.local.set({
        [BOOTSTRAP_CACHE_KEY]: {
          ...cached,
          activeResumeId: id,
          activeResumeVariantId: vId,
          updatedAt: new Date().toISOString(),
        },
      });
    }
  });
  return {
    activeResumeId: boundedText(data?.activeResumeId || id, 80),
    activeResumeVariantId: boundedText(data?.activeResumeVariantId || vId, 80),
    resume: data?.resume || null,
  };
}

async function downloadResumeFile(resumeId, format = '') {
  const raw = boundedText(resumeId, 170);
  if (!raw) throw new Error('Select a résumé variant to download.');
  const [parsedResumeId, parsedVariantId] = raw.includes('::') ? raw.split('::', 2) : [raw, ''];
  const id = boundedText(parsedResumeId, 80);
  const variantId = boundedText(parsedVariantId, 80);
  const settings = await getSettings();
  if (!settings.connectionToken)
    throw new Error('Connect Linear Job first to download your résumé.');
  const params = new URLSearchParams();
  if (format) params.set('format', String(format));
  if (variantId) params.set('variantId', variantId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const response = await fetch(
    `${settings.apiBase}${API_PREFIX}/resumes/${encodeURIComponent(id)}/file${qs}`,
    {
      method: 'GET',
      credentials: 'omit',
      headers: { Authorization: `Bearer ${settings.connectionToken}` },
      signal: AbortSignal.timeout(API_FETCH_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new ApiError(`Could not download résumé (HTTP ${response.status}).`, response.status);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!(await connectionIsCurrent(settings))) {
    throw new Error('The connection changed while downloading the résumé. Refresh and try again.');
  }
  const mimeType = boundedText(response.headers.get('content-type'), 120) || 'application/pdf';
  const filename = parseContentDispositionFilename(
    response.headers.get('content-disposition'),
    mimeType.includes('word') ? 'Resume.docx' : 'Resume.pdf',
  );
  return {
    filename,
    mimeType,
    size: bytes.byteLength,
    base64: bytesToBase64(bytes),
  };
}

function localAtsFallback(job = {}, cachedBootstrap = null) {
  const jdSkills = Array.isArray(job?.insights?.skills) ? job.insights.skills.map(String) : [];
  const userSkills = Array.isArray(cachedBootstrap?.profileSummary?.skills)
    ? cachedBootstrap.profileSummary.skills.map(String)
    : [];
  const lowerSet = new Set(userSkills.map((s) => s.toLowerCase()));
  const matchedKeywords = [];
  const missingKeywords = [];
  for (const skill of jdSkills) {
    if (lowerSet.has(skill.toLowerCase())) matchedKeywords.push(skill);
    else missingKeywords.push(skill);
  }
  // Without both the posting's skills and the profile's there is nothing to
  // measure, so report no score instead of inventing one.
  if (!jdSkills.length || !userSkills.length) {
    return {
      overallScore: null,
      verdict: '',
      matchedKeywords: [],
      missingKeywords: jdSkills,
      suggestions: [],
      source: 'local-fallback',
      reason: userSkills.length
        ? 'This posting lists no skills to compare, and the Linear Job ATS score was unavailable.'
        : 'Connect Linear Job and add skills to your profile to score this posting.',
    };
  }
  const score = Math.round((matchedKeywords.length / jdSkills.length) * 100);
  return {
    overallScore: Math.max(15, Math.min(98, score)),
    verdict: score >= 75 ? 'strong' : score >= 50 ? 'moderate' : 'stretch',
    matchedKeywords,
    missingKeywords,
    suggestions: missingKeywords.length
      ? [
          `Add concrete bullets demonstrating ${missingKeywords.slice(0, 3).join(', ')} if you have hands-on experience.`,
          'Mirror exact role terminology in your summary and top two experience entries.',
        ]
      : ['Quantify outcomes on your top experience bullets before submitting.'],
    source: 'local-fallback',
  };
}

async function scoreAtsForJob(payload = {}) {
  const job = isRecord(payload.job) ? payload.job : {};
  const description = boundedText(payload.jobDescription || job.description, 20000);
  const title = boundedText(payload.jobTitle || job.title, 240);
  const company = boundedText(payload.company || job.company, 200);
  const settings = await getSettings();
  if (settings.connectionToken && description.length >= 20) {
    try {
      const rawResume = boundedText(payload.resumeId, 170);
      const [resumeIdPart, variantIdPart] = rawResume.includes('::')
        ? rawResume.split('::', 2)
        : [rawResume, boundedText(payload.variantId, 80)];
      const res = await apiRequest(
        '/ats-score',
        {
          method: 'POST',
          body: {
            jobTitle: title,
            company,
            jobDescription: description,
            ...(resumeIdPart ? { resumeId: resumeIdPart } : {}),
            ...(variantIdPart ? { variantId: variantIdPart } : {}),
          },
        },
        settings,
      );
      const m = isRecord(res?.match) ? res.match : isRecord(res) ? res : {};
      return {
        ...m,
        overallScore: Number(m.overallScore ?? m.score ?? 0),
        verdict: m.verdict || '',
        matchedKeywords: Array.isArray(m.matchedKeywords)
          ? m.matchedKeywords
          : Array.isArray(m.matchedSkills)
            ? m.matchedSkills
            : [],
        missingKeywords: Array.isArray(m.missingKeywords)
          ? m.missingKeywords
          : Array.isArray(m.missingSkills)
            ? m.missingSkills
            : [],
        suggestions: Array.isArray(m.suggestions)
          ? m.suggestions
          : Array.isArray(m.recommendations)
            ? m.recommendations
            : [],
        source: res?.source || 'server',
      };
    } catch (error) {
      if (error?.code === 'connection_changed') throw error;
      // Fall back to deterministic skill overlap.
    }
  }
  const cached = await readBootstrapCache();
  return localAtsFallback(job, cached);
}

async function listCoverLetters() {
  const res = await apiRequest('/cover-letters');
  const items = Array.isArray(res?.items)
    ? res.items
    : Array.isArray(res?.coverLetters)
      ? res.coverLetters
      : [];
  return { items };
}

function deterministicCoverLetter(job = {}, tone = 'confident') {
  const role = job?.title ? `the ${job.title} role` : 'this opportunity';
  const company = job?.company || '';
  const atCompany = company ? ` at ${company}` : '';
  const opener =
    tone === 'concise'
      ? `I am applying for ${role}${atCompany}.`
      : `I am interested in ${role}${atCompany}.`;
  return [
    company ? `Dear ${company} hiring team,` : 'Dear hiring team,',
    '',
    opener,
    '',
    'I would welcome a conversation about the responsibilities and the experience your team is looking for.',
    '',
    'Thank you for your consideration.',
  ].join('\n');
}

async function generateCoverLetterForJob(payload = {}) {
  const job = isRecord(payload.job) ? payload.job : {};
  const title = boundedText(payload.jobTitle || job.title, 240);
  const company = boundedText(payload.company || job.company, 200);
  const description = boundedText(payload.jobDescription || job.description, 20000);
  const tone = boundedText(payload.tone || 'confident', 40);
  const settings = await getSettings();
  if (settings.connectionToken && (description || title)) {
    try {
      const rawResume = boundedText(payload.resumeId, 170);
      const [resumeIdPart, variantIdPart] = rawResume.includes('::')
        ? rawResume.split('::', 2)
        : [rawResume, boundedText(payload.variantId, 80)];
      const res = await apiRequest(
        '/cover-letters/generate',
        {
          method: 'POST',
          body: {
            jobTitle: title,
            company,
            jobDescription: description,
            tone,
            save: payload.saveToVault !== false,
            ...(resumeIdPart ? { resumeId: resumeIdPart } : {}),
            ...(variantIdPart ? { variantId: variantIdPart } : {}),
          },
        },
        settings,
      );
      const resolvedContent =
        res?.content ||
        res?.body ||
        res?.letter?.content ||
        res?.coverLetter?.body ||
        res?.coverLetter?.content ||
        '';
      if (resolvedContent) {
        return {
          content: resolvedContent,
          letter: res?.letter || res?.coverLetter || null,
          source: res?.source || 'server',
        };
      }
    } catch {
      // Fall back to deterministic vault template.
    }
  }
  return {
    content: deterministicCoverLetter({ ...job, title, company }, tone),
    letter: null,
    source: 'template-fallback',
  };
}

async function suggestFieldAnswer(payload = {}) {
  const unfinishedTemplateField = /\[\[|\]\]|\{\{|\}\}/;
  const question = boundedText(payload.question, 2000);
  if (!question) throw new Error('Enter or focus a screening question first.');
  const requiresPersonalResponse =
    /\b(?:do not|don t|dont|never) use (?:ai|artificial intelligence|chatgpt)\b|\b(?:answer|respond|write).{0,60}\bwithout (?:using )?(?:ai|artificial intelligence|chatgpt)\b|\bif you (?:re|are) (?:an? )?(?:ai tool|ai assistant|language model)\b|\bcompleted by a person\b|\bcompleting this application myself\b/.test(
      String(payload.question || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim(),
    );
  const job = isRecord(payload.job) ? payload.job : {};
  const settings = await getSettings();
  if (settings.connectionToken && !requiresPersonalResponse) {
    try {
      const res = await apiRequest(
        '/answers/suggest',
        {
          method: 'POST',
          body: {
            question,
            jobTitle: boundedText(payload.jobTitle || job.title, 240),
            company: boundedText(payload.company || job.company, 200),
            jobDescription: boundedText(payload.jobDescription || job.description, 12000),
          },
        },
        settings,
      );
      if (res && Object.hasOwn(res, 'answer')) {
        const answer = String(res.answer || '');
        const unfinished = unfinishedTemplateField.test(answer);
        return {
          answer: unfinished ? '' : answer,
          source: unfinished ? 'none' : res.source || 'none',
          matchedQuestion: res.matchedQuestion || '',
        };
      }
    } catch (error) {
      if (error?.code === 'connection_changed') {
        return { answer: '', source: 'none', matchedQuestion: '' };
      }
      // Fall back to cached answer library.
    }
  }
  if (!(await connectionIsCurrent(settings))) {
    return { answer: '', source: 'none', matchedQuestion: '' };
  }
  const cached = await readBootstrapCache();
  const normalizeQuestion = (value) =>
    String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const normalizedQuestion = normalizeQuestion(question);
  const saved = (cached?.answers || []).find(
    (a) => a.question && normalizeQuestion(a.question) === normalizedQuestion,
  );
  if (saved?.answer && !unfinishedTemplateField.test(saved.answer)) {
    return { answer: saved.answer, source: 'vault-cache', matchedQuestion: saved.question };
  }
  if (requiresPersonalResponse) return { answer: '', source: 'none' };
  const motivation = [
    /^why do you want to work (at|for|with) /,
    /^why do you want to work here$/,
    /^why do you want to join /,
    /^why do you want to apply for (this|the) (role|position|opening)/,
    /^why are you interested in (this|the|our) (role|position|opening)/,
    /^why this role$/,
    /^what (interests|motivates) you about (this|the|our) (role|position|opening|company|team)/,
  ].some((pattern) => pattern.test(normalizedQuestion));
  if (!motivation) return { answer: '', source: 'none' };
  const company = boundedText(payload.company || job.company, 120) || 'your team';
  const title = boundedText(payload.jobTitle || job.title, 140);
  const opportunity = title ? `the ${title} role` : 'this opportunity';
  return {
    answer: `I am interested in ${opportunity} at ${company} and would welcome a conversation about its responsibilities and goals.`,
    source: 'template-fallback',
  };
}

async function saveLibraryAnswer(payload = {}) {
  const question = boundedText(payload.question, 2000);
  const answer = boundedText(payload.answer, 4000);
  if (!question || !answer) throw new Error('Both question and answer are required.');
  const res = await apiRequest('/answers', {
    method: 'POST',
    body: {
      question,
      answer,
      category: boundedText(payload.category || 'general', 60),
    },
  });
  return { item: res?.item || res?.answer || { question, answer } };
}

async function getMarketAndCompanyIntel(payload = {}) {
  const job = isRecord(payload.job) ? payload.job : {};
  const title = boundedText(payload.title || job.title, 200);
  const company = boundedText(payload.company || job.company, 200);
  const location = boundedText(payload.location || job.location, 160);

  const settings = await getSettings();
  const cache = await readStatusCache();
  const companyLower = company.toLowerCase();
  const localMatches = [];
  const seenUrls = new Set();
  if (companyLower) {
    for (const item of Object.values(cache)) {
      if (!isRecord(item) || !item.canonicalUrl || seenUrls.has(item.canonicalUrl)) continue;
      if (String(item.company || '').toLowerCase() === companyLower) {
        seenUrls.add(item.canonicalUrl);
        localMatches.push({
          title: item.title || 'Tracked Role',
          status: item.status || 'saved',
          canonicalUrl: item.canonicalUrl,
          updatedAt: item.updatedAt || null,
        });
      }
    }
  }

  if (!(await connectionIsCurrent(settings))) {
    throw new Error(
      'The connection changed while loading company insights. Refresh and try again.',
    );
  }
  if (!settings.connectionToken) {
    return { connected: false, salaryBenchmark: null, companyIntel: null, localMatches };
  }
  const params = new URLSearchParams();
  if (title) params.set('title', title);
  if (company) params.set('company', company);
  if (location) params.set('location', location);
  try {
    const res = await apiRequest(`/intel?${params.toString()}`, { method: 'GET' }, settings);
    return {
      connected: true,
      salaryBenchmark: res?.salaryBenchmark || res?.salary || null,
      companyIntel: res?.companyIntel || res?.company || null,
      priorApplications: Array.isArray(res?.priorApplications)
        ? res.priorApplications
        : Array.isArray(res?.relatedApplications)
          ? res.relatedApplications
          : [],
      localMatches,
    };
  } catch (error) {
    if (error?.code === 'connection_changed') throw error;
    return {
      connected: true,
      offline: true,
      salaryBenchmark: null,
      companyIntel: null,
      localMatches,
      error: error?.message || '',
    };
  }
}

async function listContacts(payload = {}) {
  const params = new URLSearchParams();
  if (payload.company) params.set('company', boundedText(payload.company, 160));
  if (payload.q) params.set('q', boundedText(payload.q, 160));
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await apiRequest(`/contacts${qs}`);
  const items = Array.isArray(res?.items)
    ? res.items
    : Array.isArray(res?.contacts)
      ? res.contacts
      : [];
  return { items };
}

async function clipContact(payload = {}) {
  const name = boundedText(payload.name || payload.fullName, 160);
  if (!name) throw new Error('Contact name is required.');
  const company = boundedText(payload.company || payload.companyName, 160);
  const touchSummary = boundedText(payload.touchSummary, 400);
  const res = await apiRequest('/contacts', {
    method: 'POST',
    body: {
      fullName: name,
      name,
      role: boundedText(payload.role, 160),
      companyName: company,
      company,
      email: boundedText(payload.email, 180),
      linkedinUrl: boundedText(payload.linkedinUrl, 300),
      notes: boundedText(payload.notes, 1500),
      logTouch: Boolean(touchSummary || payload.logTouch),
      touchChannel: boundedText(payload.touchChannel, 40),
      touchSummary,
    },
  });
  return { contact: res?.contact || res };
}

async function readOverlayPrefs() {
  const stored = await extensionApi.storage.local.get(OVERLAY_PREFS_KEY);
  const raw = isRecord(stored?.[OVERLAY_PREFS_KEY]) ? stored[OVERLAY_PREFS_KEY] : {};
  return {
    pillEnabled: raw.pillEnabled !== false,
    snoozedDomains: boundedStringList(raw.snoozedDomains, 100, 120),
  };
}

async function writeOverlayPrefs(patch = {}) {
  const current = await readOverlayPrefs();
  const next = {
    pillEnabled: typeof patch.pillEnabled === 'boolean' ? patch.pillEnabled : current.pillEnabled,
    snoozedDomains: Array.isArray(patch.snoozedDomains)
      ? boundedStringList(patch.snoozedDomains, 100, 120)
      : current.snoozedDomains,
  };
  await extensionApi.storage.local.set({ [OVERLAY_PREFS_KEY]: next });
  return next;
}

async function batchStatusLookup(urls = []) {
  const cleanUrls = (Array.isArray(urls) ? urls : [])
    .map((u) => canonicalizeJobUrl(String(u || '')))
    .filter(Boolean)
    .slice(0, 50);
  const statuses = {};
  const settings = await getSettings();
  const cache = await readStatusCache();
  if (!(await connectionIsCurrent(settings))) return {};
  for (const url of cleanUrls) {
    const entry = cache[url];
    if (isRecord(entry) && entry.status && entry.status !== 'untracked') {
      statuses[url] = {
        status: entry.status,
        title: entry.title || '',
        company: entry.company || '',
      };
    }
  }
  if (settings.connectionToken && cleanUrls.length) {
    try {
      const remote = await apiRequest(
        '/applications/batch-status',
        {
          method: 'POST',
          body: {
            urls: cleanUrls,
            items: cleanUrls.map((u) => ({ key: u, url: u, ats: detectAts(u) || 'generic' })),
          },
        },
        settings,
      );
      const mapObj = isRecord(remote?.statuses)
        ? remote.statuses
        : isRecord(remote?.matches)
          ? remote.matches
          : null;
      if (mapObj) {
        for (const [rawKey, val] of Object.entries(mapObj)) {
          const canon = canonicalizeJobUrl(rawKey) || rawKey;
          if (isRecord(val) && val.status && val.status !== 'untracked') {
            statuses[canon] = val;
            statuses[rawKey] = val;
          }
        }
      }
    } catch (error) {
      if (error?.code === 'connection_changed') return {};
      // Offline cache still serves feed duplicate badges.
    }
  }
  return statuses;
}

async function scanFeedCardsInActiveTab() {
  const tab = await getActiveTab();
  const results = await extensionApi.scripting.executeScript({
    target: { tabId: tab.id },
    func: extractFeedJobCards,
    args: [tab.url || ''],
  });
  const rawCards = Array.isArray(results?.[0]?.result) ? results[0].result : [];
  const statuses = await batchStatusLookup(rawCards.map((c) => c.canonicalUrl || c.url));
  const cards = rawCards.map((card) => {
    const canon = canonicalizeJobUrl(card.canonicalUrl || card.url);
    const hit = statuses[canon] || statuses[card.url] || null;
    return {
      ...card,
      canonicalUrl: canon,
      status: hit?.status || 'untracked',
    };
  });
  return { cards };
}

async function batchSaveFeedJobs(items = []) {
  const connection = await getSettings();
  const list = Array.isArray(items) ? items.slice(0, 25) : [];
  let savedCount = 0;
  for (const raw of list) {
    if (!isRecord(raw) || !raw.title || !(raw.canonicalUrl || raw.url)) continue;
    const canon = canonicalizeJobUrl(raw.canonicalUrl || raw.url);
    const syntheticJob = {
      url: canon,
      canonicalUrl: canon,
      ats: boundedText(raw.ats || 'generic', 40) || 'generic',
      externalId: boundedText(raw.externalId || '', 200),
      title: boundedText(raw.title, 260),
      company: boundedText(raw.company || 'Employer', 200),
      location: boundedText(raw.location || '', 160),
      description: boundedText(raw.snippet || `${raw.title} at ${raw.company || 'Employer'}`, 2000),
      detection: { method: 'feed-card', confidence: 0.8 },
    };
    await enqueue(syntheticJob, 'saved', 'feed-batch', connection);
    savedCount += 1;
  }
  if (savedCount > 0) await flushOutbox(false).catch(() => {});
  return { savedCount };
}

function deriveSkillBuckets(job, cachedBootstrap) {
  const jdSkills = Array.isArray(job?.insights?.skills) ? job.insights.skills.map(String) : [];
  const vaultSkills = Array.isArray(cachedBootstrap?.profileSummary?.skills)
    ? cachedBootstrap.profileSummary.skills.map(String)
    : [];
  const vaultLower = new Set(vaultSkills.map((s) => s.toLowerCase()));
  const matched = [];
  const missing = [];
  for (const skill of jdSkills) {
    if (vaultLower.has(skill.toLowerCase())) matched.push(skill);
    else missing.push(skill);
  }
  for (const vSkill of vaultSkills) {
    if (matched.length >= 16) break;
    if (!matched.some((m) => m.toLowerCase() === vSkill.toLowerCase())) {
      matched.push(vSkill);
    }
  }
  const risks = [];
  if (job?.insights?.policySignals?.sponsorship === 'no') {
    risks.push('no visa sponsorship', 'without sponsorship', 'not sponsor');
  }
  if (job?.insights?.policySignals?.clearance && job.insights.policySignals.clearance !== 'none') {
    risks.push('security clearance', 'ts/sci', 'secret clearance', 'us citizen');
  }
  return { matched: matched.slice(0, 20), missing: missing.slice(0, 14), risks };
}

async function toggleHighlightInActiveTab(payload = {}) {
  const tab = await getActiveTab();
  const job = isRecord(payload.job)
    ? payload.job
    : await extractFromTab(tab.id, tab.url).catch(() => null);
  const cached = await readBootstrapCache();
  const buckets = deriveSkillBuckets(job || {}, cached);

  if (extensionApi.tabs?.sendMessage) {
    const firstTry = await Promise.resolve(
      extensionApi.tabs.sendMessage(tab.id, {
        action: 'overlay:toggleHighlight',
        ...buckets,
        ...(typeof payload.force === 'boolean' ? { force: payload.force } : {}),
      }),
    ).catch(() => null);
    if (firstTry?.ok) return firstTry;
  }

  // Inject job-overlay.js on-demand into the active tab when activeTab/host permission allows.
  await extensionApi.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['job-overlay.js'],
  });
  if (extensionApi.tabs?.sendMessage) {
    const secondTry = await Promise.resolve(
      extensionApi.tabs.sendMessage(tab.id, {
        action: 'overlay:toggleHighlight',
        ...buckets,
        force: payload.force !== false,
      }),
    ).catch(() => null);
    if (secondTry?.ok) return secondTry;
  }
  return { highlighted: false, count: 0 };
}

async function readSnapshots() {
  const stored = await extensionApi.storage.local.get(SNAPSHOTS_KEY);
  return Array.isArray(stored?.[SNAPSHOTS_KEY]) ? stored[SNAPSHOTS_KEY] : [];
}

async function saveJobSnapshot(job = {}) {
  const canonicalUrl = canonicalizeJobUrl(job.canonicalUrl || job.url || '');
  if (!canonicalUrl || !job.title)
    throw new Error('Inspect a valid job page before saving a snapshot.');
  const markdown = boundedText(
    job.snapshotMarkdown ||
      `# ${job.title}\n\n**Company:** ${job.company || 'Unknown'}  \n**Location:** ${job.location || 'Unspecified'}  \n**URL:** ${canonicalUrl}\n\n---\n\n${job.description || ''}`,
    30000,
  );
  const snapshots = await readSnapshots();
  const id = job.fingerprint || shortHash(canonicalUrl);
  const entry = {
    id,
    title: boundedText(job.title, 240),
    company: boundedText(job.company, 200),
    location: boundedText(job.location, 160),
    canonicalUrl,
    markdown,
    savedAt: new Date().toISOString(),
  };
  const next = [
    entry,
    ...snapshots.filter((item) => item?.id !== id && item?.canonicalUrl !== canonicalUrl),
  ].slice(0, MAX_SNAPSHOTS);
  await extensionApi.storage.local.set({ [SNAPSHOTS_KEY]: next });
  return { snapshot: entry, count: next.length };
}

async function deleteJobSnapshot(id) {
  const snapshots = await readSnapshots();
  const next = snapshots.filter((item) => item?.id !== id && item?.canonicalUrl !== id);
  await extensionApi.storage.local.set({ [SNAPSHOTS_KEY]: next });
  return { count: next.length };
}

async function listPipelineItems(payload = {}) {
  const statusFilter = boundedText(payload.status, 32).toLowerCase();
  const query = boundedText(payload.q, 160);
  const settings = await getSettings();
  if (settings.connectionToken) {
    try {
      const params = new URLSearchParams();
      if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
      if (query) params.set('q', query);
      params.set('limit', String(Math.min(50, Math.max(5, Number(payload.limit || 25)))));
      const res = await apiRequest(
        `/applications?${params.toString()}`,
        { method: 'GET' },
        settings,
      );
      return {
        connected: true,
        items: Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.applications)
            ? res.applications
            : [],
        total: Number(res?.total || 0),
        counts: isRecord(res?.counts) ? res.counts : {},
        interviewEvents: Array.isArray(res?.interviewEvents) ? res.interviewEvents : [],
      };
    } catch (error) {
      if (error?.code === 'connection_changed') throw error;
      // Fall back to cached pipeline items offline.
    }
  }
  const exported = await exportApplicationData();
  const filtered = exported.applications.filter((item) => {
    if (statusFilter && statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (query) {
      const hay = `${item.title} ${item.company} ${item.location}`.toLowerCase();
      if (!hay.includes(query.toLowerCase())) return false;
    }
    return true;
  });
  return {
    connected: Boolean(settings.connectionToken),
    offline: true,
    items: filtered,
    total: filtered.length,
    counts: {},
  };
}

async function patchPipelineApplication(payload = {}) {
  const id = boundedText(payload.id, 100);
  if (!id) throw new Error('Application ID is required.');
  const settings = await getSettings();
  const body = {};
  if (payload.status && validLifecycleStatus(payload.status)) {
    body.status = validLifecycleStatus(payload.status);
  }
  if (typeof payload.notes === 'string') {
    body.notes = boundedText(payload.notes, 5000);
  }
  const res = await apiRequest(
    `/applications/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body,
    },
    settings,
  );
  const app = res?.application || res;
  const rawAppUrl = app?.canonicalUrl || app?.sourceUrl || app?.jobUrl || app?.job?.applyUrl || '';
  await withOutboxLock(async () => {
    if (!(await connectionIsCurrent(settings))) {
      throw new Error(
        'The connection changed while updating the application. Refresh and try again.',
      );
    }
    if (rawAppUrl) {
      const canon = canonicalizeJobUrl(rawAppUrl);
      if (canon && body.status) {
        const title = app.jobTitle || app.title || app.job?.title || '';
        const company =
          app.jobCompany || app.companyName || app.company || app.job?.companyName || '';
        await cacheStatus(
          {
            canonicalUrl: canon,
            fingerprint:
              app.fingerprint ||
              fingerprintJob({ canonicalUrl: canon, url: rawAppUrl, company, title }),
            title,
            company,
          },
          body.status,
        );
      }
      if (canon && typeof body.notes === 'string') {
        const existing = await getJobNotesTags(canon);
        await saveJobNotesTags(canon, body.notes, existing.tags);
      }
    }
  });
  return { application: app };
}

async function getInboxSummary() {
  const settings = await getSettings();
  if (!settings.connectionToken) {
    return { connected: false, address: '', unreadCount: 0, items: [] };
  }
  const res = await apiRequest('/inbox/summary', { method: 'GET' }, settings);
  let items = Array.isArray(res?.items) ? res.items : [];
  if (!items.length && isRecord(res?.verification) && res.verification.found) {
    const v = res.verification;
    items = [
      {
        subject: boundedText(v.subject || 'Employer verification code', 200),
        fromAddress: boundedText(v.from || '', 180),
        code: boundedText(v.code || '', 32),
        verificationLink: boundedText(v.link || '', 500),
        receivedAt: v.receivedAt || null,
      },
    ];
  }
  return {
    connected: true,
    address: boundedText(res?.address || res?.applyInboxAddress, 180),
    unreadCount: Math.max(0, Number(res?.unreadCount || 0)),
    items,
  };
}

function bridgeAiApplyFields(aiApply, cachedBoot) {
  const activeRun = isRecord(aiApply?.active) ? aiApply.active : null;
  const status = isRecord(aiApply?.status) ? aiApply.status : null;
  return {
    aiApply,
    aiApplyEnabled: Boolean(aiApply?.enabled),
    aiApplyEntitled: status ? status.entitled !== false : true,
    aiApplyBusy: Boolean(activeRun),
    aiApplyPermission: typeof aiApply?.permission === 'boolean' ? aiApply.permission : null,
    aiApplyQueued: Math.max(0, Number(status?.queued) || 0),
    aiApplyNeedsUser: Math.max(0, Number(status?.needsUser) || 0),
    aiApplyActiveStep: activeRun?.step ? boundedText(activeRun.step, 120) : null,
    activeRunTitle: activeRun?.title ? String(activeRun.title) : null,
    applyInboxAddress: cachedBoot?.applyInboxAddress || null,
  };
}

const BRIDGE_CAPABILITIES = Object.freeze(['openJob', 'companionStats', 'themeSync']);
const APP_THEME_KEY = 'linearJobAppTheme';
const WEEKLY_GOAL_KEY = 'linearJobWeeklyGoal';

// The web app reports its resolved theme on every ping so the popup's Auto
// theme can match it. Written only when it changes.
async function rememberAppTheme(theme) {
  if (theme !== 'light' && theme !== 'dark') return;
  const stored = await extensionApi.storage.local.get(APP_THEME_KEY);
  if (stored?.[APP_THEME_KEY] !== theme) {
    await extensionApi.storage.local.set({ [APP_THEME_KEY]: theme });
  }
}

// Counts only (never titles, companies, or snippet text) for the web app's
// Companion week strip.
async function readCompanionSummary(now = new Date()) {
  const stored = await extensionApi.storage.local.get([
    ACTIVITY_KEY,
    WEEKLY_GOAL_KEY,
    REMINDERS_KEY,
    'linearJobSnippetsV1',
    OUTBOX_KEY,
  ]);
  return companionKit.companionSummary(
    {
      activity: stored?.[ACTIVITY_KEY],
      weeklyGoal: stored?.[WEEKLY_GOAL_KEY],
      reminders: stored?.[REMINDERS_KEY],
      snippets: stored?.linearJobSnippetsV1,
      outbox: stored?.[OUTBOX_KEY],
    },
    now,
  );
}

const FIRST_PARTY_API_HOSTS = new Set([
  'linearbits.com',
  'www.linearbits.com',
  'learn-dev.linearbits.com',
]);

// A page can only pair the extension with LinearBits itself or with its own
// origin (local development), never with a third-party API.
function isTrustedPairingApi(apiBase, senderOrigin) {
  if (configuredWorkspaceOrigin) return apiBase === configuredWorkspaceOrigin;
  try {
    const api = new URL(apiBase);
    if (api.protocol === 'https:' && FIRST_PARTY_API_HOSTS.has(api.hostname)) return true;
    const sender = new URL(senderOrigin);
    if (api.origin === sender.origin) return true;
    // Local development: a loopback page may pair with a loopback API on another port.
    const loopback = (host) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    return loopback(api.hostname) && loopback(sender.hostname);
  } catch {
    return false;
  }
}

function sameWorkspaceOrigin(left, right) {
  try {
    const normalize = (value) => {
      const url = new URL(value);
      if (url.hostname === 'www.linearbits.com') url.hostname = 'linearbits.com';
      if (url.hostname === '127.0.0.1') url.hostname = 'localhost';
      return url.origin;
    };
    return normalize(left) === normalize(right);
  } catch {
    return false;
  }
}

async function handleBridgeMessage(message, sender) {
  const version = boundedText(extensionApi.runtime?.getManifest?.()?.version || '0.5.0', 32);
  const runnerActions = new Set([
    'bridge:setAiApplyRunner',
    'bridge:runAiApplyNow',
    'bridge:focusRunTab',
    'bridge:getTelemetry',
    'bridge:getRunSnapshot',
  ]);
  if (runnerActions.has(message.action)) {
    const settings = await getSettings();
    if (!sameWorkspaceOrigin(sender?.url || sender?.tab?.url, settings.appBase)) {
      return {
        ok: false,
        error: 'Companion is paired with another workspace. Connect it here first.',
      };
    }
  }
  switch (message.action) {
    case 'bridge:ping': {
      const [pub, aiApply, cachedBoot] = await Promise.all([
        publicSettings(),
        aiApplyRunner.getState(),
        readBootstrapCache(),
      ]);
      if (!sameWorkspaceOrigin(sender?.url || sender?.tab?.url, pub.appBase)) {
        return {
          ok: true,
          installed: true,
          version,
          capabilities: BRIDGE_CAPABILITIES,
          connected: false,
          apiBase: pub.apiBase,
          appBase: pub.appBase,
          aiApplyEnabled: false,
          aiApplyBusy: false,
          activeRunTitle: null,
          applyInboxAddress: null,
          companion: null,
        };
      }
      // Auto follows LinearBits once paired; before that it follows the system.
      if (pub.connected) await rememberAppTheme(message.theme).catch(() => {});
      return {
        ok: true,
        installed: true,
        version,
        capabilities: BRIDGE_CAPABILITIES,
        connected: pub.connected,
        apiBase: pub.apiBase,
        appBase: pub.appBase,
        ...(pub.connected ? { companion: await readCompanionSummary() } : {}),
        ...bridgeAiApplyFields(aiApply, cachedBoot),
      };
    }
    case 'bridge:openJob': {
      const url = typeof message.url === 'string' ? message.url.trim() : '';
      let parsed = null;
      try {
        parsed = new URL(url);
      } catch {
        // Rejected below.
      }
      if (!parsed || !['https:', 'http:'].includes(parsed.protocol) || url.length > 2048) {
        return { ok: false, error: 'That job link cannot be opened.' };
      }
      // sidePanel.open() needs the click's user activation, so it must run
      // before anything else is awaited.
      const windowId = sender?.tab?.windowId;
      const panelOpened =
        extensionApi.sidePanel?.open && windowId
          ? extensionApi.sidePanel.open({ windowId }).then(
              () => true,
              () => false,
            )
          : Promise.resolve(false);
      const [sidePanel] = await Promise.all([
        panelOpened,
        extensionApi.tabs.create({
          url: parsed.toString(),
          active: true,
          ...(windowId ? { windowId } : {}),
          ...(sender?.tab?.id ? { openerTabId: sender.tab.id } : {}),
        }),
      ]);
      return { ok: true, opened: true, sidePanel };
    }
    case 'bridge:pair': {
      const originUrl = sender?.url || sender?.tab?.url || '';
      let defaultOrigin = defaultWorkspaceOrigin;
      try {
        defaultOrigin = new URL(originUrl).origin;
      } catch {
        // Keep default.
      }
      const apiBase = cleanBase(message.apiBase || defaultOrigin, defaultOrigin);
      if (!isTrustedPairingApi(apiBase, defaultOrigin)) {
        throw new Error(
          configuredWorkspaceOrigin
            ? 'Pairing is only allowed with the configured workspace server.'
            : 'Pairing is only allowed with LinearBits or this page’s own server.',
        );
      }
      const appBase = cleanBase(
        message.appBase || `${defaultOrigin}/jobs`,
        `${defaultOrigin}/jobs`,
      );
      if (configuredWorkspaceOrigin && new URL(appBase).origin !== configuredWorkspaceOrigin) {
        throw new Error('The Jobs app must use the configured workspace origin.');
      }
      const token =
        typeof message.connectionToken === 'string'
          ? message.connectionToken.trim()
          : typeof message.token === 'string'
            ? message.token.trim()
            : '';
      if (!token) throw new Error('Connection token is missing from pairing request.');
      const verified = await testConnectionSettings({ apiBase, appBase, connectionToken: token });
      const saved = await saveSettings({ apiBase, appBase, connectionToken: token });
      const boot = await getCompanionBootstrap({ refresh: true }).catch(() => null);
      let aiApply = await aiApplyRunner.getState({ refresh: true });
      if (!aiApply?.enabled && aiApply?.permission && aiApply?.status?.enabled) {
        aiApply = await aiApplyRunner.setEnabled(true).catch(() => aiApply);
      }
      return {
        ok: true,
        paired: true,
        connected: Boolean(saved?.connected),
        version,
        apiVersion: verified.apiVersion,
        settings: saved,
        ...bridgeAiApplyFields(aiApply, boot),
      };
    }
    case 'bridge:openSidePanel': {
      const windowId = sender?.tab?.windowId;
      const tabId = sender?.tab?.id;
      if (extensionApi.sidePanel?.open && (windowId || tabId)) {
        try {
          await extensionApi.sidePanel.open(windowId ? { windowId } : { tabId });
          return { ok: true };
        } catch {
          if (tabId && windowId) {
            try {
              await extensionApi.sidePanel.open({ tabId });
              return { ok: true };
            } catch {
              // Fall through to helpful manual instruction below.
            }
          }
          return {
            ok: false,
            error:
              'Press Alt+Shift+K or click the Linear Job icon in Chrome to open the Side Panel.',
          };
        }
      }
      return { ok: false, error: 'Chrome Side Panel API is unavailable in this window.' };
    }
    case 'bridge:setAiApplyRunner': {
      const [aiApply, cachedBoot] = await Promise.all([
        aiApplyRunner.setEnabled(message.enabled === true),
        readBootstrapCache(),
      ]);
      return { ok: true, ...bridgeAiApplyFields(aiApply, cachedBoot) };
    }
    case 'bridge:runAiApplyNow': {
      const [aiApply, cachedBoot] = await Promise.all([
        aiApplyRunner.runNow(),
        readBootstrapCache(),
      ]);
      return { ok: true, ...bridgeAiApplyFields(aiApply, cachedBoot) };
    }
    case 'bridge:focusRunTab': {
      const focused = await aiApplyRunner.focusRunTab(message.runId);
      return { ok: true, focused: Boolean(focused) };
    }
    case 'bridge:getTelemetry': {
      const [aiApply, cachedBoot] = await Promise.all([
        aiApplyRunner.getState({ refresh: message.refresh === true }),
        readBootstrapCache(),
      ]);
      return {
        ok: true,
        telemetry: {
          active: aiApply?.active || null,
          last: aiApply?.last || null,
          recentEvents: aiApply?.recentEvents || [],
          status: aiApply?.status || null,
          enabled: aiApply?.enabled === true,
          permission: aiApply?.permission,
          error: aiApply?.error || null,
        },
        ...bridgeAiApplyFields(aiApply, cachedBoot),
      };
    }
    case 'bridge:getRunSnapshot': {
      const snapshot = await aiApplyRunner.snapshotRun(message.runId);
      return { ok: true, snapshot: snapshot || null };
    }
    default:
      return { ok: false, error: 'Unsupported bridge command.' };
  }
}

// Feed badges are inserted into the page's own DOM, where its scripts can read them. A page may
// only ask about links on its own site, never plant links to other boards to read your history.
function samePageSiteUrls(urls, pageUrl) {
  let page;
  try {
    page = new URL(String(pageUrl || ''));
  } catch {
    return [];
  }
  const site = (url) => url.hostname.toLowerCase().replace(/^www\./, '');
  return (Array.isArray(urls) ? urls : []).filter((raw) => {
    try {
      const url = new URL(String(raw || ''));
      return url.protocol === page.protocol && site(url) === site(page);
    } catch {
      return false;
    }
  });
}

async function handleOverlayMessage(message, sender) {
  const tabId = sender?.tab?.id;
  if (!tabId) return { ok: false, error: 'Missing sender tab.' };
  switch (message.action) {
    case 'overlay:getState': {
      const prefs = await readOverlayPrefs();
      let domain = '';
      try {
        domain = new URL(sender.tab.url || '').hostname.toLowerCase();
      } catch {
        domain = '';
      }
      const snoozed = domain
        ? prefs.snoozedDomains.some((d) => domain === d || domain.endsWith(`.${d}`))
        : false;
      const [job, frameIds, cachedBoot] = await Promise.all([
        extractFromTab(tabId, sender.tab.url).catch(() => null),
        probeApplicationFrames(tabId).catch(() => []),
        readBootstrapCache(),
      ]);
      if (!job && !frameIds.length) {
        return {
          ok: true,
          pillEnabled: prefs.pillEnabled,
          snoozed,
          hasJob: false,
          hasApplyForm: false,
        };
      }
      const refreshSettings = await getSettings();
      const statusInfo = job
        ? refreshSettings.refreshTrackedJobs && supportsTrackedRefresh(job)
          ? await lookupStatus(job)
          : await cachedStatus(job)
        : { status: 'untracked' };
      if (job) await maybeRefreshTrackedJob(job, statusInfo, refreshSettings).catch(() => {});
      const buckets = deriveSkillBuckets(job || {}, cachedBoot);
      const [catalog, fit] = job
        ? await Promise.all([
            catalogMatch(job).catch(() => ({ offline: true })),
            fetchExtensionJobFit(job).catch(() => null),
          ])
        : [null, null];
      const rating = job ? companionKit.ratePosting(job, catalog) : null;
      const policy = job?.insights?.policySignals || null;
      const riskLevel =
        rating?.level === 'high' ? 'high' : rating?.level === 'caution' ? 'warn' : 'unknown';
      let riskSummary = rating
        ? `${rating.label}. ${rating.summary} Evidence rating, not proof of safety.`
        : 'Posting not assessed';
      if (
        (policy?.sponsorship === 'no' || fit?.sponsorship === 'no') &&
        cachedBoot?.profileSummary?.requiresSponsorship === true
      ) {
        riskSummary += ' Eligibility: posting states visa sponsorship is not offered.';
      }
      const statusLabels = {
        untracked: 'Untracked',
        saved: 'Saved',
        applied: 'Applied',
        interviewing: 'Interviewing',
        offer: 'Offer',
        rejected: 'Rejected',
        withdrawn: 'Withdrawn',
      };
      const computedMatch =
        fit?.matched && typeof fit.score === 'number'
          ? fit.score
          : typeof statusInfo.matchScore === 'number'
            ? statusInfo.matchScore
            : job
              ? localAtsFallback(job, cachedBoot).overallScore
              : null;
      return {
        ok: true,
        pillEnabled: prefs.pillEnabled,
        snoozed,
        hasJob: Boolean(job),
        hasApplyForm: frameIds.length > 0,
        status: statusInfo.status || 'untracked',
        statusLabel: statusLabels[statusInfo.status] || 'Untracked',
        matchScore: computedMatch,
        riskLevel,
        riskSummary,
        postingRating: rating
          ? { score: rating.score, label: rating.label, level: rating.level }
          : null,
        matchedSkills:
          Array.isArray(fit?.matchedSkills) && fit.matchedSkills.length
            ? fit.matchedSkills
            : buckets.matched,
        missingSkills:
          Array.isArray(fit?.missingSkills) && fit.missingSkills.length
            ? fit.missingSkills
            : buckets.missing,
        riskTerms: buckets.risks,
        warmContactsCount: typeof fit?.warmContactsCount === 'number' ? fit.warmContactsCount : 0,
        warmContacts: Array.isArray(fit?.warmContacts) ? fit.warmContacts : [],
        reapplyConflict: fit?.reapplyConflict || null,
        ghostScore: typeof fit?.ghostScore === 'number' ? fit.ghostScore : null,
        sponsorship: fit?.sponsorship || '',
        recommendedResumeTitle: fit?.recommendedResumeTitle || '',
      };
    }
    case 'overlay:save': {
      const job = await extractFromTab(tabId, sender.tab.url);
      const res = await upsertFromPopup(job, 'saved', 'overlay-pill', tabId);
      return { ok: true, ...res };
    }
    case 'overlay:autofill': {
      const res = await runAutofill({ tabId });
      return { ok: true, filled: res.count };
    }
    case 'overlay:batchStatus': {
      const statuses = await batchStatusLookup(
        samePageSiteUrls(message.urls, sender.url || sender.tab.url),
      );
      return { ok: true, statuses };
    }
    case 'overlay:suggestAnswer': {
      const job = await extractFromTab(tabId, sender.tab.url).catch(() => ({}));
      const res = await suggestFieldAnswer({
        question: message.question,
        job,
      });
      return { ok: true, ...res };
    }
    case 'overlay:openSidePanel': {
      const windowId = sender.tab.windowId;
      if (windowId && extensionApi.sidePanel?.open) {
        await extensionApi.sidePanel.open({ windowId });
        return { ok: true };
      }
      return { ok: false, error: 'Side panel unavailable.' };
    }
    case 'overlay:snoozeDomain': {
      const domain = boundedText(message.domain, 120).toLowerCase();
      if (!domain) return { ok: false };
      const prefs = await readOverlayPrefs();
      const next = [...new Set([...prefs.snoozedDomains, domain])];
      await writeOverlayPrefs({ snoozedDomains: next });
      return { ok: true, snoozedDomains: next };
    }
    default:
      return { ok: false, error: 'Unsupported overlay action.' };
  }
}

function setupContextMenus() {
  if (!extensionApi.contextMenus?.create) return;
  try {
    extensionApi.contextMenus.removeAll(() => {
      extensionApi.contextMenus.create({
        id: 'linear-job-save',
        title: 'Save Job to Linear Job',
        contexts: ['page', 'selection', 'link'],
      });
      extensionApi.contextMenus.create({
        id: 'linear-job-fill',
        title: 'Autofill Application Form',
        contexts: ['page', 'editable'],
      });
      extensionApi.contextMenus.create({
        id: 'linear-job-highlight-jd',
        title: 'Highlight Matched & Missing JD Skills',
        contexts: ['page', 'selection'],
      });
      extensionApi.contextMenus.create({
        id: 'linear-job-clip-contact',
        title: 'Clip Selected Contact to Linear Job CRM',
        contexts: ['selection'],
      });
      extensionApi.contextMenus.create({
        id: 'linear-job-sidepanel',
        title: 'Open Linear Job Side Panel',
        contexts: ['action', 'page'],
      });
    });
  } catch {
    // Ignore context menu initialization error
  }
}

async function handleMessage(message, sender) {
  const denied = authorizeMessage(message, sender);
  if (denied) return denied;
  if (String(message?.action || '').startsWith('bridge:')) {
    return handleBridgeMessage(message, sender);
  }
  if (String(message?.action || '').startsWith('overlay:')) {
    return handleOverlayMessage(message, sender);
  }
  switch (message?.action) {
    case 'inspect':
      return { ok: true, ...(await inspectActiveTab()), settings: await publicSettings() };
    case 'getSettings':
      return { ok: true, settings: await publicSettings() };
    case 'setSettings':
      return { ok: true, settings: await saveSettings(message.settings) };
    case 'testConnection':
      return { ok: true, connected: true, ...(await testConnectionSettings(message.settings)) };
    case 'save':
      return {
        ok: true,
        ...(await upsertFromPopup(message.job, message.status || 'saved', 'popup-save', 0, {
          refreshOnly: message.refreshOnly === true,
          notes: message.notes,
          tags: message.tags,
          resumeId: message.resumeId,
          resumeVariantId: message.resumeVariantId,
        })),
      };
    case 'markApplied':
      return {
        ok: true,
        ...(await upsertFromPopup(message.job, 'applied', 'popup-manual', 0, {
          notes: message.notes,
          tags: message.tags,
          resumeId: message.resumeId,
          resumeVariantId: message.resumeVariantId,
        })),
      };
    case 'setStatus':
      return {
        ok: true,
        ...(await upsertFromPopup(message.job, message.status || 'saved', 'status-override', 0, {
          notes: message.notes,
          tags: message.tags,
          forgetStatus: typeof message.undoOf === 'string' ? message.undoOf : '',
          forgetAt: typeof message.undoAt === 'string' ? message.undoAt : '',
        })),
      };
    case 'fill':
      return { ok: true, ...(await runAutofill()) };
    case 'fillSelected':
      return { ok: true, ...(await runSelectedAutofill(message)) };
    case 'previewAutofill':
      return { ok: true, ...(await previewAutofill()) };
    case 'undoAutofill':
      return { ok: true, ...(await runUndoAutofill()) };
    case 'openSidePanel': {
      const tab = await getActiveTab().catch(() => null);
      const windowId = sender.tab?.windowId || tab?.windowId;
      if (windowId && extensionApi.sidePanel?.open) {
        await extensionApi.sidePanel.open({ windowId });
        return { ok: true };
      }
      return { ok: false, error: 'Side panel API unavailable.' };
    }
    case 'checkDuplicate':
      return { ok: true, ...(await checkDuplicateJob(message.job)) };
    case 'catalogMatch':
      return { ok: true, ...(await catalogMatch(message.job, { force: Boolean(message.force) })) };
    case 'jobFit':
      return {
        ok: true,
        ...(await fetchExtensionJobFit(message.job, { force: Boolean(message.force) })),
      };
    case 'saveNotesTags': {
      const initialSettings = getSettings().catch(() => null);
      return await withOutboxLock(async () => {
        const settings = await initialSettings;
        if (!settings || !(await connectionIsCurrent(settings))) {
          throw new Error('The connection changed while saving notes. Refresh and try again.');
        }
        return saveJobNotesTags(
          message.key || message.fingerprint || message.url,
          message.notes,
          message.tags,
        );
      });
    }
    case 'getNotesTags':
      return {
        ok: true,
        ...(await getJobNotesTags(message.key || message.fingerprint || message.url)),
      };
    case 'setFollowUpReminder':
      return await setFollowUpReminder(message.job, message.targetDate);
    case 'clearFollowUpReminder':
      return await clearFollowUpReminder(message.job);
    case 'getCustomFieldRules':
      return { ok: true, rules: await getCustomFieldRules() };
    case 'saveCustomFieldRule':
      return await saveCustomFieldRule(message.rule);
    case 'deleteCustomFieldRule':
      return await deleteCustomFieldRule(message.id);
    case 'getOutboxDetails':
      return { ok: true, items: await getOutboxDetails() };
    case 'deleteOutboxItem':
      return await deleteOutboxItem(message.id);
    case 'retryOutboxItem':
      return await retryOutboxItem(message.id);
    case 'exportApplicationData':
      return { ok: true, ...(await exportApplicationData()) };
    case 'aiApply:getState':
      return { ok: true, ...(await aiApplyRunner.getState({ refresh: Boolean(message.refresh) })) };
    case 'aiApply:setEnabled':
      return { ok: true, ...(await aiApplyRunner.setEnabled(message.enabled === true)) };
    case 'aiApply:runNow':
      return { ok: true, ...(await aiApplyRunner.runNow()) };
    case 'importAndAiApply':
      return {
        ok: true,
        ...(await importAndAiApply(message.job, {
          notes: message.notes,
          tags: message.tags,
          resumeId: message.resumeId,
          resumeVariantId: message.resumeVariantId,
        })),
      };
    case 'getCompanionBootstrap':
      return {
        ok: true,
        ...(await getCompanionBootstrap({ refresh: Boolean(message.refresh) })),
      };
    case 'listResumes':
      return { ok: true, ...(await listResumes()) };
    case 'setActiveResume':
      return { ok: true, ...(await setActiveResume(message.resumeId)) };
    case 'recommendResumes':
      return { ok: true, ...(await recommendResumesForJob(message.job)) };
    case 'downloadResumeFile':
      return { ok: true, ...(await downloadResumeFile(message.resumeId, message.format)) };
    case 'scoreAts':
      return { ok: true, ...(await scoreAtsForJob(message)) };
    case 'listCoverLetters':
      return { ok: true, ...(await listCoverLetters()) };
    case 'generateCoverLetter':
      return { ok: true, ...(await generateCoverLetterForJob(message)) };
    case 'suggestAnswer':
      return { ok: true, ...(await suggestFieldAnswer(message)) };
    case 'saveAnswer':
      return { ok: true, ...(await saveLibraryAnswer(message)) };
    case 'getIntel':
      return { ok: true, ...(await getMarketAndCompanyIntel(message)) };
    case 'listContacts':
      return { ok: true, ...(await listContacts(message)) };
    case 'clipContact':
      return { ok: true, ...(await clipContact(message)) };
    case 'toggleHighlightKeywords':
      return { ok: true, ...(await toggleHighlightInActiveTab(message)) };
    case 'scanFeedCards':
      return { ok: true, ...(await scanFeedCardsInActiveTab()) };
    case 'batchSaveJobs':
      return { ok: true, ...(await batchSaveFeedJobs(message.jobs)) };
    case 'saveSnapshot':
      return { ok: true, ...(await saveJobSnapshot(message.job)) };
    case 'getSnapshots':
      return { ok: true, items: await readSnapshots() };
    case 'deleteSnapshot':
      return { ok: true, ...(await deleteJobSnapshot(message.id)) };
    case 'getLearnPrep': {
      const settings = await getSettings();
      return { ok: true, plan: buildLearnPrepPlan(message.job || {}, settings.appBase) };
    }
    case 'listPipeline':
      return { ok: true, ...(await listPipelineItems(message)) };
    case 'patchApplication':
      return { ok: true, ...(await patchPipelineApplication(message)) };
    case 'getInboxSummary':
      return { ok: true, ...(await getInboxSummary()) };
    case 'getOverlayPrefs':
      return { ok: true, prefs: await readOverlayPrefs() };
    case 'setOverlayPrefs':
      return { ok: true, prefs: await writeOverlayPrefs(message.prefs) };
    case 'enableTracking':
      return { ok: true, ...(await enableTracking(message.urls || [message.url])) };
    case 'disableTracking':
      return { ok: true, ...(await disableTracking(message.urls || [message.url])) };
    case 'getDiagnostics':
    case 'diagnostics':
      return { ok: true, diagnostics: await getDiagnostics() };
    case 'flushOutbox':
      return { ok: true, ...(await flushOutbox(true)) };
    case 'retryDeadLetters': {
      const recovery = await retryDeadLetters();
      const sync = recovery.restored ? await flushOutbox(false) : null;
      return { ok: true, ...recovery, ...(sync ? { sync } : {}) };
    }
    case 'watcher:submission':
    case 'watcher:page':
    case 'watcher:ready':
      return handleWatcher(message, sender);
    default:
      return { ok: false, error: 'Unknown extension action.' };
  }
}

extensionApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error) =>
      sendResponse({
        ok: false,
        error: error?.message || String(error),
        status: error?.status || 0,
        ...(error?.code ? { code: error.code } : {}),
      }),
    );
  return true;
});

async function runMaintenance(force = false) {
  extensionApi.alarms?.create?.(RETRY_ALARM, { periodInMinutes: 5 });
  await cleanupStaleState();
  return flushOutbox(force);
}

// Chrome may drop alarms on update or restart; follow-ups live in storage, so
// re-arm every future one (past-due ones fire once, a minute from now).
async function restoreReminderAlarms(now = Date.now()) {
  if (!extensionApi.alarms?.create) return;
  const stored = await extensionApi.storage.local.get(REMINDERS_KEY);
  const reminders = isRecord(stored?.[REMINDERS_KEY]) ? stored[REMINDERS_KEY] : {};
  for (const [key, item] of Object.entries(reminders)) {
    const when = Date.parse(item?.targetDate || '');
    if (!Number.isFinite(when)) continue;
    const name = `${REMINDER_ALARM_PREFIX}${key}`;
    const existing = await extensionApi.alarms.get?.(name).catch?.(() => null);
    if (existing) continue;
    // Past-due reminders already show under Track → Follow-ups due; don't re-notify.
    if (when > now) extensionApi.alarms.create(name, { when });
  }
}

// The popup's What's-new card compares this with the running version: a fresh
// install starts current (no card); an update keeps the version it came from.
async function rememberInstallVersion(details) {
  const current = extensionApi.runtime?.getManifest?.()?.version || '';
  const stored = await extensionApi.storage.local.get('linearJobSeenVersion');
  if (stored?.linearJobSeenVersion) return;
  const seen = details?.reason === 'update' ? details.previousVersion || '' : current;
  if (seen) await extensionApi.storage.local.set({ linearJobSeenVersion: seen });
}

extensionApi.runtime.onInstalled.addListener((details) => {
  rememberInstallVersion(details).catch(() => {});
  setupContextMenus();
  runMaintenance(false).catch(() => {});
  aiApplyRunner.resume().catch(() => {});
  restoreReminderAlarms().catch(() => {});
});

extensionApi.runtime.onStartup.addListener(() => {
  setupContextMenus();
  runMaintenance(false).catch(() => {});
  aiApplyRunner.resume().catch(() => {});
  restoreReminderAlarms().catch(() => {});
});

async function sendOverlayToast(tabId, text) {
  if (!tabId || !text) return;
  if (extensionApi.action?.setBadgeText) {
    try {
      await Promise.resolve(extensionApi.action.setBadgeText({ tabId, text: '✓' }));
      setTimeout(() => {
        Promise.resolve(extensionApi.action?.setBadgeText?.({ tabId, text: '' })).catch(() => {});
      }, 2200);
    } catch {
      // Ignore badge update errors
    }
  }
  if (extensionApi.tabs?.sendMessage) {
    const first = await Promise.resolve(
      extensionApi.tabs.sendMessage(tabId, { action: 'overlay:showToast', text }),
    ).catch(() => null);
    if (first?.ok) return;
  }
  try {
    await extensionApi.scripting.executeScript({
      target: { tabId },
      files: ['job-overlay.js'],
    });
    if (extensionApi.tabs?.sendMessage) {
      await Promise.resolve(
        extensionApi.tabs.sendMessage(tabId, { action: 'overlay:showToast', text }),
      ).catch(() => null);
    }
  } catch {
    // Ignore toast injection errors on restricted pages
  }
}

if (extensionApi.contextMenus?.onClicked?.addListener) {
  extensionApi.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab?.id) return;
    try {
      if (info.menuItemId === 'linear-job-sidepanel') {
        if (extensionApi.sidePanel?.open && tab.windowId) {
          await extensionApi.sidePanel.open({ windowId: tab.windowId });
        }
      } else if (info.menuItemId === 'linear-job-save') {
        const job = await extractFromTab(tab.id, tab.url);
        if (job) {
          await upsertFromPopup(job, 'saved', 'context-menu', tab.id);
          await sendOverlayToast(
            tab.id,
            `Saved "${boundedText(job.title || 'Job', 60)}" to Linear Job.`,
          );
        }
      } else if (info.menuItemId === 'linear-job-fill') {
        const res = await runAutofill({ tabId: tab.id });
        await sendOverlayToast(
          tab.id,
          res?.count
            ? `Autofilled ${res.count} field(s) from your vault.`
            : 'No empty matching fields found.',
        );
      } else if (info.menuItemId === 'linear-job-highlight-jd') {
        const res = await toggleHighlightInActiveTab({});
        await sendOverlayToast(
          tab.id,
          res?.highlighted
            ? `Highlighted ${res.count || 0} JD skill & policy signal(s).`
            : 'Cleared JD skill highlights.',
        );
      } else if (info.menuItemId === 'linear-job-clip-contact' && info.selectionText) {
        const job = await extractFromTab(tab.id, tab.url).catch(() => ({}));
        const rawSel = String(info.selectionText || '').trim();
        const emailMatch = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(rawSel);
        const namePart = rawSel.split(/[|\n,—–-]/)[0]?.trim() || 'Hiring Contact';
        await clipContact({
          name: namePart.slice(0, 100),
          company: job?.company || '',
          email: emailMatch ? emailMatch[0] : '',
          notes: `Clipped from ${tab.url || 'job page'}: ${rawSel.slice(0, 280)}`,
        });
        await sendOverlayToast(
          tab.id,
          `Clipped "${namePart.slice(0, 48)}" to Linear Job Contacts.`,
        );
      }
    } catch (error) {
      await sendOverlayToast(
        tab.id,
        error?.message || 'Could not complete Linear Job action on this page.',
      );
    }
  });
}

if (extensionApi.commands?.onCommand?.addListener) {
  extensionApi.commands.onCommand.addListener(async (command) => {
    if (command === '_execute_side_panel') {
      const tab = await getActiveTab().catch(() => null);
      if (tab?.windowId && extensionApi.sidePanel?.open) {
        await extensionApi.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    }
  });
}

function escapeOmniboxXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

if (extensionApi.omnibox?.onInputChanged?.addListener) {
  extensionApi.omnibox.setDefaultSuggestion?.({
    description: 'Linear Job — search tracked roles or type "ai", "resumes", "inbox", or "learn"',
  });
  extensionApi.omnibox.onInputChanged.addListener(async (text, suggest) => {
    try {
      const settings = await getSettings();
      const q = String(text || '')
        .trim()
        .toLowerCase();
      const suggestions = [
        {
          content: `${settings.appBase}/pipeline${q ? `?q=${encodeURIComponent(q)}` : ''}`,
          description: `Open Linear Job Pipeline${q ? ` matching <match>${escapeOmniboxXml(q)}</match>` : ''}`,
        },
        {
          content: `${settings.appBase}/apply/ai`,
          description: 'Open <match>AI Apply</match> Queue & Runner Controls',
        },
      ];
      const exported = await exportApplicationData();
      for (const item of exported.applications) {
        if (suggestions.length >= 6) break;
        const hay = `${item.title} ${item.company} ${item.status}`.toLowerCase();
        if (!q || hay.includes(q)) {
          suggestions.push({
            content: item.url,
            description: `<match>${escapeOmniboxXml(item.title || 'Job')}</match> at ${escapeOmniboxXml(item.company || 'Employer')} <dim>(${escapeOmniboxXml(item.status)})</dim>`,
          });
        }
      }
      suggest(suggestions.slice(0, 6));
    } catch {
      // Ignore omnibox suggestion errors.
    }
  });
  extensionApi.omnibox.onInputEntered?.addListener?.(async (text, disposition) => {
    try {
      const settings = await getSettings();
      const trimmed = String(text || '').trim();
      let targetUrl = `${settings.appBase}/pipeline`;
      if (/^https?:\/\//i.test(trimmed)) {
        targetUrl = trimmed;
      } else if (/^ai(-apply)?$/i.test(trimmed)) {
        targetUrl = `${settings.appBase}/apply/ai`;
      } else if (/^resumes?$/i.test(trimmed)) {
        targetUrl = `${settings.appBase}/resumes`;
      } else if (/^inbox$/i.test(trimmed)) {
        targetUrl = `${settings.appBase}/pipeline/inbox`;
      } else if (/^learn$/i.test(trimmed)) {
        const origin = new URL(settings.appBase).origin;
        targetUrl = `${origin}/learn`;
      } else if (trimmed) {
        targetUrl = `${settings.appBase}/pipeline?q=${encodeURIComponent(trimmed)}`;
      }
      if (disposition === 'newForegroundTab' || disposition === 'newBackgroundTab') {
        await extensionApi.tabs.create({
          url: targetUrl,
          active: disposition === 'newForegroundTab',
        });
      } else {
        const tab = await getActiveTab().catch(() => null);
        if (tab?.id) await extensionApi.tabs.update(tab.id, { url: targetUrl });
        else await extensionApi.tabs.create({ url: targetUrl });
      }
    } catch {
      // Ignore omnibox navigation errors.
    }
  });
}

function broadcastTabUpdated(tabId) {
  if (!extensionApi.runtime?.sendMessage) return;
  try {
    Promise.resolve(
      extensionApi.runtime.sendMessage({ action: 'companion:tabUpdated', tabId }),
    ).catch(() => {});
  } catch {
    // No open popup/sidepanel listener.
  }
}

extensionApi.tabs?.onActivated?.addListener?.((activeInfo) => {
  if (activeInfo?.tabId) broadcastTabUpdated(activeInfo.tabId);
});

// Background tabs (AI Apply runs, preloads) finishing a load must not
// re-render the side panel's current job.
extensionApi.tabs?.onUpdated?.addListener?.((tabId, changeInfo, tab) => {
  if (changeInfo?.status === 'complete' && tab?.active !== false) broadcastTabUpdated(tabId);
});

extensionApi.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RETRY_ALARM) {
    runMaintenance(false).catch(() => {});
  } else if (alarm.name === AI_APPLY_ALARM) {
    aiApplyRunner.tick().catch(() => {});
  } else if (alarm.name.startsWith(REMINDER_ALARM_PREFIX)) {
    const key = alarm.name.slice(REMINDER_ALARM_PREFIX.length);
    extensionApi.storage.local
      .get(REMINDERS_KEY)
      .then((stored) => {
        const reminders = stored?.[REMINDERS_KEY] || {};
        const item = reminders[key];
        if (item && extensionApi.notifications?.create) {
          extensionApi.notifications.create(alarm.name, {
            type: 'basic',
            iconUrl: extensionApi.runtime?.getURL?.('icons/icon128.png') || '',
            title: `Linear Job Follow-up: ${item.company || 'Job Application'}`,
            message: `Time to follow up on ${item.title || 'your application'}.`,
            priority: 1,
          });
        }
      })
      .catch(() => {});
  }
});

if (typeof globalThis.addEventListener === 'function') {
  globalThis.addEventListener('online', () => runMaintenance(false).catch(() => {}));
}

extensionApi.tabs.onRemoved.addListener((tabId) => {
  aiApplyRunner.handleTabRemoved(tabId);
  extensionApi.storage.local.get(PENDING_KEY).then((stored) => {
    const pending = isRecord(stored[PENDING_KEY]) ? stored[PENDING_KEY] : {};
    let changed = false;
    for (const key of Object.keys(pending)) {
      if (key === String(tabId) || key.startsWith(`${tabId}:`)) {
        delete pending[key];
        changed = true;
      }
    }
    if (changed) extensionApi.storage.local.set({ [PENDING_KEY]: pending });
  });
});

extensionApi.tabs.onCreated?.addListener?.((tab) => aiApplyRunner.handleTabCreated(tab));
extensionApi.notifications?.onClicked?.addListener?.((id) => {
  if (String(id).startsWith(REMINDER_ALARM_PREFIX)) {
    openReminderRole(String(id).slice(REMINDER_ALARM_PREFIX.length)).catch(() => {});
    return;
  }
  aiApplyRunner.handleNotificationClicked(id).catch(() => {});
});

async function openReminderRole(key) {
  const stored = await extensionApi.storage.local.get(REMINDERS_KEY);
  const item = isRecord(stored?.[REMINDERS_KEY]) ? stored[REMINDERS_KEY][key] : null;
  const url = canonicalizeJobUrl(item?.canonicalUrl || '');
  if (url && /^https?:/.test(url)) await extensionApi.tabs.create({ url });
  extensionApi.notifications?.clear?.(`${REMINDER_ALARM_PREFIX}${key}`);
}
