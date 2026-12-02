const extensionApi = globalThis.browser || globalThis.chrome;
const configuredWorkspaceUrl = extensionApi.runtime?.getManifest?.()?.homepage_url;
const defaultWorkspaceOrigin = configuredWorkspaceUrl
  ? new URL(configuredWorkspaceUrl).origin
  : 'https://linearbits.com';
const kit = globalThis.LinearJobKit;
const { startOfDay, dayKey, weekStats } = kit;
const ACCENT_KEY = 'linearJobAccent';
const APP_THEME_KEY = 'linearJobAppTheme';
const SEEN_VERSION_KEY = 'linearJobSeenVersion';
const GOAL_CELEBRATED_KEY = 'linearJobGoalCelebrated';
// Learn page that takes a free-text skill query (gap chips link here).
const LEARN_SKILL_SEARCH_PATH = '/learn/tech?q=';
const LEARN_FLAGS_KEY = 'linearJobLearnFlags';
const LEARN_FLAGS_TTL_MS = 6 * 3600_000;
const RECENT_JOBS_KEY = 'linearJobRecentJobsV1';
const MAX_RECENT_JOBS = 5;
const MAX_TEXT_LENGTH = 240;

const ELEMENT_IDS = [
  'popupMain',
  'connectionBadge',
  'connectionBadgeText',
  'openCommandPalette',
  'rescan',
  'themeToggle',
  'dockSidePanel',
  'helpToggle',
  'status',
  'outbox',
  'shortcutHelp',
  'shortcutHelpSummary',
  'workspaceTablist',
  'tab-job',
  'tab-apply',
  'tab-settings',
  'panel-job',
  'panel-apply',
  'panel-settings',
  'companyFavicon',
  'companyAvatar',
  'role',
  'company',
  'location',
  'source',
  'jobStatus',
  'statusSelect',
  'readTimeBadge',
  'complexityBadge',
  'duplicateAlert',
  'postStrip',
  'postAvatar',
  'postAuthor',
  'postHeadline',
  'postOpen',
  'postRoles',
  'catalogMatch',
  'catalogTitle',
  'catalogHint',
  'catalogOpen',
  'catalogFacts',
  'catalogCandidates',
  'catalogMore',
  'catalogMoreSummary',
  'catalogRoles',
  'catalogCapture',
  'deadlineAlert',
  'nextLabel',
  'nextHint',
  'nextAction',
  'importAiApply',
  'save',
  'applied',
  'fill',
  'previewFillBtn',
  'undoFillBtn',
  'highlightJdBtn',
  'editJob',
  'editJobLabel',
  'copySummary',
  'openPitch',
  'jobEditor',
  'editTitle',
  'editCompany',
  'editLocation',
  'applyEdits',
  'cancelEdit',
  'pitchDrawer',
  'pitchInMail',
  'copyInMailPitch',
  'pitchElevator',
  'copyElevatorPitch',
  'pitchSalary',
  'copySalaryPitch',
  'postingHealthCard',
  'postingHealthBadge',
  'postingHealthSummary',
  'postingHealthFlags',
  'refreshPostingRating',
  'policyRadarCard',
  'policyRadarBadge',
  'policyRadarFacts',
  'policyRadarAlert',
  'insightsPanel',
  'insightsSummary',
  'insightFacts',
  'completenessGroup',
  'completeness',
  'completenessText',
  'skillsGroup',
  'skillsMatchBadge',
  'skills',
  'matchedSkillsGroup',
  'matchedSkills',
  'missingSkillsGroup',
  'copyMissingSkills',
  'missingSkills',
  'signalsGroup',
  'signals',
  'feedScannerCard',
  'scanFeedBtn',
  'batchSaveFeedBtn',
  'feedScannerHint',
  'feedCardsList',
  'snapshotCard',
  'saveSnapshotBtn',
  'copySnapshotBtn',
  'snapshotsList',
  'tailorResumeBtn',
  'resumeSelect',
  'resumeFitHint',
  'setActiveResumeBtn',
  'downloadResumePdfBtn',
  'downloadResumeDocxBtn',
  'atsScoreBadge',
  'runAtsScoreBtn',
  'atsScoreSummary',
  'atsMatchedList',
  'atsMissingList',
  'atsSuggestionsList',
  'coverLetterSourceBadge',
  'coverLetterTone',
  'generateCoverLetterBtn',
  'copyCoverLetterBtn',
  'coverLetterOutput',
  'answerSourceBadge',
  'answerQuestionInput',
  'suggestAnswerBtn',
  'copyAnswerBtn',
  'saveAnswerLibraryBtn',
  'answerDraftOutput',
  'inboxUnreadBadge',
  'refreshInboxBtn',
  'inboxAddressText',
  'copyInboxAddressBtn',
  'inboxItemsList',
  'aiApplyToggle',
  'aiApplyState',
  'aiApplyRun',
  'aiApplyQueue',
  'aiApplyRunNowBtn',
  'aiApplyOpen',
  'aiApplyTimeline',
  'salaryCard',
  'salaryTransparency',
  'salaryDisplay',
  'salaryNormalized',
  'marketBenchmarkCard',
  'refreshIntelBtn',
  'marketBenchmarkHint',
  'marketBenchmarkStats',
  'benchP25',
  'benchMedian',
  'benchP75',
  'companyDossierCard',
  'companyOpenRolesBadge',
  'companyDossierSummary',
  'companyDossierFacts',
  'companyPriorList',
  'detectedContactsList',
  'contactNameInput',
  'contactRoleInput',
  'contactEmailInput',
  'contactLinkedinInput',
  'clipContactBtn',
  'savedContactsList',
  'learnPrepCard',
  'learnRoleTrack',
  'learnSeniorityFocus',
  'learnPatternsList',
  'learnTechList',
  'learnRoomsList',
  'openLearnMockBtn',
  'openLearnDojoBtn',
  'openLearnCompanyBtn',
  'pipelineCountBadge',
  'refreshPipelineBtn',
  'pipelineSearchInput',
  'pipelineStatusFilter',
  'pipelineList',
  'candidateNotes',
  'notesSavedIndicator',
  'tagsList',
  'newTagInput',
  'addTagBtn',
  'quickTags',
  'exportCalendar',
  'activeReminder',
  'reminderDateText',
  'cancelReminder',
  'remind3d',
  'remind7d',
  'remind14d',
  'recentPanel',
  'recentCount',
  'recentSearch',
  'filterAll',
  'filterSaved',
  'filterApplied',
  'filterInterview',
  'filterOffer',
  'recentEmpty',
  'recentJobs',
  'exportCsv',
  'exportJson',
  'clearRecent',
  'openApp',
  'pairFromWebBtn',
  'settingsPanel',
  'apiBase',
  'appBase',
  'connectionToken',
  'connect',
  'clearToken',
  'retry',
  'overlayPillToggle',
  'tracking',
  'refreshTrackedJobs',
  'clearSnoozedDomainsBtn',
  'snoozedDomainsNote',
  'customRulesPanel',
  'customRuleSelector',
  'customRuleRole',
  'addCustomRuleBtn',
  'customRulesList',
  'outboxInspectorPanel',
  'outboxItemsList',
  'commandPalette',
  'closeCommandPaletteBtn',
  'commandPaletteInput',
  'commandPaletteList',
  'autofillPreviewDialog',
  'closePreviewDialogBtn',
  'autofillPreviewMeta',
  'autofillPreviewList',
  'confirmPreviewFillBtn',
  'selectAllPreviewBtn',
  'aiApplyChip',
  'fitRing',
  'fitRingArc',
  'fitRingValue',
  'fitRingLabel',
  'heroChips',
  'tab-track',
  'panel-track',
  'applyTabBadge',
  'trackTabBadge',
  'skillMeter',
  'skillMeterFill',
  'skillsProfileHint',
  'payPanel',
  'paySummary',
  'contactsPanel',
  'contactsSummary',
  'resumeSummary',
  'atsPanel',
  'snippetsCount',
  'snippetsEmpty',
  'snippetsList',
  'snippetLabelInput',
  'snippetValueInput',
  'addSnippetBtn',
  'snippetSuggestions',
  'todayCard',
  'goalRingArc',
  'goalRingValue',
  'goalHeadline',
  'goalSubline',
  'weekBars',
  'streakValue',
  'dueFollowUps',
  'dueFollowUpsList',
  'snapshotsCount',
  'connectionSummary',
  'goalSummary',
  'goalInput',
  'goalMinus',
  'goalPlus',
  'customRulesCount',
  'outboxSummary',
  'versionText',
  'roleEmpty',
  'copyLinkBtn',
  'pitchReferral',
  'copyReferralPitch',
  'pitchThanks',
  'copyThanksPitch',
  'whatsNewCard',
  'whatsNewTitle',
  'whatsNewList',
  'dismissWhatsNew',
  'companyResearch',
  'companyResearchLinks',
  'downloadCoverLetterBtn',
  'coverLetterCount',
  'answerCount',
  'snippetsKeyHint',
  'copyRecapBtn',
  'exportActivityBtn',
  'remind1d',
  'appearancePanel',
  'appearanceSummary',
  'themeSeg',
  'accentPicker',
  'toast',
  'toastAction',
  'confettiLayer',
];

const elements = Object.fromEntries(ELEMENT_IDS.map((id) => [id, document.getElementById(id)]));

const busyControlIds = [
  'importAiApply',
  'save',
  'applied',
  'fill',
  'previewFillBtn',
  'tracking',
  'nextAction',
  'editJob',
  'copySummary',
  'openPitch',
  'rescan',
  'clearRecent',
  'exportCsv',
  'exportJson',
  'saveSnapshotBtn',
  'applyEdits',
  'connect',
  'clearToken',
  'retry',
];

let state = {
  activeTab: 'job',
  job: null,
  settings: {
    apiBase: defaultWorkspaceOrigin,
    appBase: `${defaultWorkspaceOrigin}/jobs`,
    connected: false,
  },
  bootstrap: null,
  resumes: [],
  activeResumeId: '',
  feedCards: [],
  autofillPreview: null,
  learnPlan: null,
  overlayPrefs: { pillEnabled: true, snoozedDomains: [] },
  tracking: false,
  canDisableTracking: false,
  currentStatus: 'untracked',
  queued: false,
  matchScore: null,
  matchVerdict: '',
  outboxCount: 0,
  recentJobs: [],
  nextAction: '',
  editorOpen: false,
  pitchOpen: false,
  busy: false,
  aiApply: null,
};

const AI_APPLY_ORIGIN = 'https://*/*';
const aiApplySetupPage =
  typeof location !== 'undefined' &&
  new URL(location.href).searchParams.get('setup') === 'ai-apply';
const AI_APPLY_POLL_MS = 3000;
let aiApplyBusy = false;

let currentTags = [];
const pendingNotesSaves = new Map();
let pipelineDebounceTimer = null;
let recentSearchTerm = '';
let recentStatusFilter = 'all';
let commandActiveIndex = 0;
let filteredCommands = [];
let statusHideTimer = null;
let snippets = [];
let weeklyGoal = 10;
const SNIPPETS_KEY = 'linearJobSnippetsV1';
const ACTIVITY_KEY = 'linearJobActivityV1';
const REMINDERS_KEY = 'linearJobReminders';
const WEEKLY_GOAL_KEY = 'linearJobWeeklyGoal';
const MAX_SNIPPETS = 30;
const VIEW_PREFS_KEY = 'linearJobViewPrefs';

function cleanText(value, maxLength = MAX_TEXT_LENGTH) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function stringList(value, maxItems = 12) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,|]/)
      : [];
  return [...new Set(values.map((item) => cleanText(item, 80)).filter(Boolean))].slice(0, maxItems);
}

function safeNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value)))
    return Number(value);
  return null;
}

function formatMoney(value, currency) {
  const number = safeNumber(value);
  if (number === null) return '';
  const normalizedCurrency = cleanText(currency, 3).toUpperCase();
  if (!normalizedCurrency) {
    return new Intl.NumberFormat(undefined, {
      maximumFractionDigits: number >= 1000 ? 0 : 2,
    }).format(number);
  }
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: normalizedCurrency,
      maximumFractionDigits: number >= 1000 ? 0 : 2,
    }).format(number);
  } catch {
    return `${normalizedCurrency} ${number.toLocaleString()}`;
  }
}

function salaryLabel(value) {
  if (typeof value === 'string') return cleanText(value, 100);
  if (!value || typeof value !== 'object') return '';
  const formatted = cleanText(value.display || value.formatted || value.text, 100);
  if (formatted) return formatted;
  const minimum = formatMoney(value.min ?? value.minimum, value.currency);
  const maximum = formatMoney(value.max ?? value.maximum, value.currency);
  const exactValue =
    minimum || maximum
      ? ''
      : safeNumber(value.value) !== null
        ? formatMoney(value.value, value.currency)
        : cleanText(value.value, 80);
  const range = minimum && maximum ? `${minimum}–${maximum}` : minimum || maximum || exactValue;
  const period = cleanText(value.unit || value.period, 24).replace(/^\/+\s*/, '');
  return range ? `${range}${period ? ` / ${period}` : ''}` : '';
}

function normalizeSalaryBreakdown(salaryObj) {
  if (!salaryObj || typeof salaryObj !== 'object') return null;
  const min = safeNumber(salaryObj.min ?? salaryObj.minimum);
  const max = safeNumber(salaryObj.max ?? salaryObj.maximum);
  const val = safeNumber(salaryObj.value);
  const currency = cleanText(salaryObj.currency, 3).toUpperCase() || 'USD';
  const unit = cleanText(salaryObj.unit || salaryObj.period, 20).toLowerCase();

  const low = min ?? val;
  const high = max ?? val;
  if (low === null && high === null) return null;

  let annualMin = null;
  let annualMax = null;
  let hourlyMin = null;
  let hourlyMax = null;

  if (unit.includes('hour') || unit === 'hr') {
    hourlyMin = low;
    hourlyMax = high;
    annualMin = low !== null ? low * 2080 : null;
    annualMax = high !== null ? high * 2080 : null;
  } else if (unit.includes('month') || unit === 'mo') {
    annualMin = low !== null ? low * 12 : null;
    annualMax = high !== null ? high * 12 : null;
    hourlyMin = annualMin !== null ? Math.round(annualMin / 2080) : null;
    hourlyMax = annualMax !== null ? Math.round(annualMax / 2080) : null;
  } else if (unit.includes('week') || unit === 'wk') {
    annualMin = low !== null ? low * 52 : null;
    annualMax = high !== null ? high * 52 : null;
    hourlyMin = annualMin !== null ? Math.round(annualMin / 2080) : null;
    hourlyMax = annualMax !== null ? Math.round(annualMax / 2080) : null;
  } else if (unit.includes('day')) {
    annualMin = low !== null ? low * 260 : null;
    annualMax = high !== null ? high * 260 : null;
    hourlyMin = low !== null ? Math.round(low / 8) : null;
    hourlyMax = high !== null ? Math.round(high / 8) : null;
  } else {
    annualMin = low;
    annualMax = high;
    hourlyMin = low !== null ? Math.round(low / 2080) : null;
    hourlyMax = high !== null ? Math.round(high / 2080) : null;
  }

  const formatRange = (lo, hi, cur, suffix) => {
    const fLo = lo !== null ? formatMoney(lo, cur) : '';
    const fHi = hi !== null ? formatMoney(hi, cur) : '';
    if (fLo && fHi && fLo !== fHi) return `${fLo}–${fHi}${suffix}`;
    if (fLo || fHi) return `${fLo || fHi}${suffix}`;
    return '';
  };

  const annualStr = formatRange(annualMin, annualMax, currency, ' / yr');
  const hourlyStr = formatRange(hourlyMin, hourlyMax, currency, ' / hr');

  let normalizedDetail = '';
  if (unit.includes('hour') || unit === 'hr') {
    if (annualStr) normalizedDetail = `Est. ${annualStr} (full-time)`;
  } else if (hourlyStr) {
    normalizedDetail = `Est. ${hourlyStr}`;
  }

  return {
    raw: salaryLabel(salaryObj),
    annual: annualStr,
    hourly: hourlyStr,
    normalizedDetail,
    isDisclosed: Boolean(low || high),
  };
}

function signalLabel(value) {
  if (typeof value === 'string') return cleanText(value, 140);
  if (!value || typeof value !== 'object') return '';
  const label = cleanText(value.label, 70);
  const message = cleanText(value.message, 140);
  if (label && message && label.toLowerCase() !== message.toLowerCase())
    return `${label}: ${message}`;
  return label || message;
}

function normalizeInsights(job) {
  const raw = job?.insights && typeof job.insights === 'object' ? job.insights : {};
  const completenessValue = safeNumber(raw.completeness);
  const completeness =
    completenessValue === null
      ? null
      : Math.round(
          Math.max(
            0,
            Math.min(100, completenessValue <= 1 ? completenessValue * 100 : completenessValue),
          ),
        );
  return {
    employmentTypes: stringList(raw.employmentTypes, 4),
    workplaceType: cleanText(raw.workplaceType, 60),
    salary: salaryLabel(raw.salary),
    validThrough: cleanText(raw.validThrough || job?.validThrough, 80),
    seniority: cleanText(raw.seniority, 60),
    skills: stringList(raw.skills, 12),
    completeness,
    signals: (Array.isArray(raw.signals) ? raw.signals : [])
      .map(signalLabel)
      .filter(Boolean)
      .slice(0, 6),
    readingTime: raw.readingTime && typeof raw.readingTime === 'object' ? raw.readingTime : null,
    complexity: raw.complexity && typeof raw.complexity === 'object' ? raw.complexity : null,
    postingHealth:
      raw.postingHealth && typeof raw.postingHealth === 'object' ? raw.postingHealth : null,
    policySignals:
      raw.policySignals && typeof raw.policySignals === 'object' ? raw.policySignals : null,
  };
}

function deadlineInfo(value, now = new Date()) {
  const raw = cleanText(value, 80);
  if (!raw) return null;
  let deadline;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]) - 1;
    const day = Number(dateOnly[3]);
    deadline = new Date(year, month, day, 23, 59, 59, 999);
    if (
      deadline.getFullYear() !== year ||
      deadline.getMonth() !== month ||
      deadline.getDate() !== day
    ) {
      return null;
    }
  } else {
    deadline = new Date(raw);
  }
  if (Number.isNaN(deadline.getTime())) return null;
  const current = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(current.getTime())) return null;
  const dayMs = 86_400_000;
  const days = dateOnly
    ? Math.round(
        (new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])).getTime() -
          new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime()) /
          dayMs,
      )
    : deadline.getTime() < current.getTime()
      ? Math.min(
          -1,
          Math.round(
            (new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate()).getTime() -
              new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime()) /
              dayMs,
          ),
        )
      : Math.round(
          (new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate()).getTime() -
            new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime()) /
            dayMs,
        );
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(deadline);
  if (days < 0) {
    return {
      days,
      dateLabel,
      tone: 'danger',
      warning: `Deadline passed ${Math.abs(days)} day${days === -1 ? '' : 's'} ago. Verify the posting before acting.`,
    };
  }
  if (days === 0)
    return { days, dateLabel, tone: 'warning', warning: 'Application deadline is today.' };
  if (days <= 3) {
    return {
      days,
      dateLabel,
      tone: 'warning',
      warning: `Application deadline is in ${days} day${days === 1 ? '' : 's'}.`,
    };
  }
  if (days <= 14)
    return {
      days,
      dateLabel,
      tone: 'warning',
      warning: `Apply by ${dateLabel} · ${days} days left.`,
    };
  return { days, dateLabel, tone: '', warning: '' };
}

function sanitizeJobUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    url.username = '';
    url.password = '';
    url.hash = '';
    const trackingKeys = new Set([
      'dclid',
      'fbclid',
      'gclid',
      'gh_src',
      'lever-source',
      'mc_cid',
      'mc_eid',
      'msclkid',
    ]);
    const sensitiveKeys = new Set([
      'access_token',
      'api_key',
      'apikey',
      'auth',
      'authorization',
      'candidate',
      'candidate_id',
      'code',
      'cv',
      'email',
      'id_token',
      'invite_token',
      'jwt',
      'refresh_token',
      'resume',
      'secret',
      'session',
      'session_id',
      'sessionid',
      'signature',
      'token',
    ]);
    for (const [key, value] of [...url.searchParams.entries()]) {
      const lower = key.toLowerCase();
      const publicGreenhouseToken =
        lower === 'token' &&
        /(^|\.)(greenhouse\.io|grnh\.se)$/.test(url.hostname.toLowerCase()) &&
        /\/(embed|jobs?)(\/|$)/i.test(url.pathname);
      if (
        !publicGreenhouseToken &&
        (lower.startsWith('utm_') ||
          lower.includes('token') ||
          trackingKeys.has(lower) ||
          sensitiveKeys.has(lower) ||
          value.length > 240)
      ) {
        url.searchParams.delete(key);
      }
    }
    return url.toString();
  } catch {
    return '';
  }
}

function sanitizedJobSummary(job) {
  if (!job) return '';
  const insights = normalizeInsights(job);
  const title = cleanText(job.title, 160) || 'Untitled role';
  const company = cleanText(job.company, 160);
  const location = cleanText(job.location, 160);
  const url = sanitizeJobUrl(job.canonicalUrl || job.url || job.source);
  const deadline = deadlineInfo(insights.validThrough);
  const lines = [company ? `${title} — ${company}` : title];
  if (location) lines.push(location);
  const arrangement = [...insights.employmentTypes, insights.workplaceType]
    .filter(Boolean)
    .join(' · ');
  if (arrangement) lines.push(arrangement);
  if (insights.salary) lines.push(insights.salary);
  if (deadline) lines.push(`Apply by ${deadline.dateLabel}`);
  if (insights.skills.length) lines.push(`Skills: ${insights.skills.slice(0, 8).join(', ')}`);
  if (url) lines.push(url);
  return lines.join('\n');
}

let toastActionHandler = null;
let toastActionCurrent = null;

function setStatus(message, kind = '', { quiet = false, action = null } = {}) {
  elements.status.textContent = message;
  elements.status.className = kind;
  if (typeof clearTimeout === 'function') clearTimeout(statusHideTimer);
  const show = !quiet && Boolean(message) && message !== 'Ready.';
  toastActionHandler = show && action?.run ? action.run : null;
  toastActionCurrent = toastActionHandler ? action : null;
  if (elements.toastAction) {
    elements.toastAction.hidden = !toastActionHandler;
    elements.toastAction.textContent = action?.label || 'Undo';
  }
  if (elements.status.dataset) elements.status.dataset.show = String(show);
  if (elements.toast?.dataset) elements.toast.dataset.show = String(show);
  if (show && typeof setTimeout === 'function') {
    statusHideTimer = setTimeout(
      () => {
        if (elements.status.dataset) elements.status.dataset.show = 'false';
        if (elements.toast?.dataset) elements.toast.dataset.show = 'false';
        if (elements.toastAction) elements.toastAction.hidden = true;
        toastActionHandler = null;
        toastActionCurrent = null;
      },
      toastActionHandler ? 7000 : kind === 'err' || kind === 'warn' ? 6000 : 3200,
    );
  }
}

elements.toastAction?.addEventListener('click', () => {
  const run = toastActionHandler;
  toastActionHandler = null;
  toastActionCurrent = null;
  if (elements.toastAction) elements.toastAction.hidden = true;
  if (run) Promise.resolve(run()).catch(() => {});
});

const STATUS_LABELS = {
  saved: 'Saved',
  applied: 'Applied',
  interviewing: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

function isTrackedStatus(status) {
  return Object.prototype.hasOwnProperty.call(STATUS_LABELS, status);
}

function statusLabel(status, queued) {
  if (queued) return 'Queued';
  return STATUS_LABELS[status] || 'Not tracked';
}

function appendFact(label, value, container = elements.insightFacts) {
  if (!value || !container) return;
  const item = document.createElement('span');
  item.className = 'fact';
  const name = document.createElement('strong');
  name.textContent = `${label}: `;
  item.append(name, document.createTextNode(value));
  container.append(item);
}

function getCandidateSkills() {
  const fromBootstrap = state.bootstrap?.profileSummary?.skills;
  return Array.isArray(fromBootstrap) ? fromBootstrap.filter((s) => typeof s === 'string') : [];
}

// --- 4-Tab Workspace (`Role` · `Apply` · `Track` · `Settings`) ---------------
const TAB_KEYS = ['job', 'apply', 'track', 'settings'];
const TAB_ALIASES = {
  role: 'job',
  intel: 'job',
  kit: 'apply',
  pipeline: 'track',
  today: 'track',
};
const INTEL_SECTION_IDS = ['payPanel', 'companyDossierCard', 'contactsPanel', 'learnPrepCard'];

function activateTab(tabKey, { focusTab = false } = {}) {
  const mapped = TAB_ALIASES[tabKey] || tabKey;
  const next = TAB_KEYS.includes(mapped) ? mapped : 'job';
  state.activeTab = next;
  for (const key of TAB_KEYS) {
    const tabBtn = elements[`tab-${key}`];
    const panel = elements[`panel-${key}`];
    const selected = key === next;
    if (tabBtn) {
      tabBtn.setAttribute('aria-selected', String(selected));
      tabBtn.setAttribute('tabindex', selected ? '0' : '-1');
      if (selected) tabBtn.setAttribute('focusgroupstart', '');
      else if (tabBtn.removeAttribute) tabBtn.removeAttribute('focusgroupstart');
      if (selected && focusTab) tabBtn.focus();
    }
    if (panel) {
      if (selected) {
        panel.hidden = false;
        if (panel.removeAttribute) panel.removeAttribute('hidden');
      } else {
        panel.hidden = true;
        panel.setAttribute('hidden', 'until-found');
      }
    }
  }
  writeViewPref('tab', next === 'settings' ? 'job' : next);
  if (next === 'job') {
    if (intelSectionOpen()) loadIntelAndPrep().catch(() => {});
  } else if (next === 'apply') {
    loadResumes().catch(() => {});
    loadInboxSummary().catch(() => {});
    renderSnippets();
  } else if (next === 'track') {
    loadSyncedPipeline().catch(() => {});
    loadSnapshots().catch(() => {});
    renderToday().catch(() => {});
  } else if (next === 'settings') {
    loadOverlayPrefs().catch(() => {});
    loadCustomRules().catch(() => {});
    loadOutboxDetails().catch(() => {});
  }
}

for (const key of TAB_KEYS) {
  elements[`tab-${key}`]?.addEventListener('click', () => activateTab(key));
  elements[`panel-${key}`]?.addEventListener('beforematch', () => activateTab(key));
}

if (
  elements.workspaceTablist &&
  !(typeof HTMLElement !== 'undefined' && 'focusgroup' in HTMLElement.prototype)
) {
  elements.workspaceTablist.addEventListener('keydown', (event) => {
    const idx = TAB_KEYS.indexOf(state.activeTab);
    if (idx < 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % TAB_KEYS.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + TAB_KEYS.length) % TAB_KEYS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = TAB_KEYS.length - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      activateTab(TAB_KEYS[nextIdx], { focusTab: true });
    }
  });
}

// --- Modal Dialog Helpers (<dialog closedby="any">) -------------------------
function wireLightDismissDialog(dialogEl) {
  if (!dialogEl) return;
  if (!(typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype)) {
    dialogEl.addEventListener('click', (event) => {
      if (event.target !== dialogEl) return;
      if (typeof dialogEl.getBoundingClientRect === 'function') {
        const rect = dialogEl.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (isDialogContent && (rect.width > 0 || rect.height > 0)) return;
      }
      if (typeof dialogEl.close === 'function') {
        dialogEl.close();
      }
    });
  }
}

wireLightDismissDialog(elements.commandPalette);
wireLightDismissDialog(elements.autofillPreviewDialog);

function openModal(dialogEl) {
  if (!dialogEl) return;
  if (typeof dialogEl.showModal === 'function') {
    if (!dialogEl.open) dialogEl.showModal();
  } else {
    dialogEl.open = true;
    dialogEl.hidden = false;
  }
}

function closeModal(dialogEl) {
  if (!dialogEl) return;
  if (typeof dialogEl.close === 'function') {
    if (dialogEl.open) dialogEl.close();
  } else {
    dialogEl.open = false;
  }
}

// --- Skills, Health & Policy Renderers --------------------------------------
function renderSkillsAndGaps(skills) {
  elements.skills.replaceChildren();
  if (elements.matchedSkills) elements.matchedSkills.replaceChildren();
  if (elements.missingSkills) elements.missingSkills.replaceChildren();
  if (!skills.length) {
    state.skillMatch = null;
    elements.skillsGroup.hidden = true;
    return;
  }
  elements.skillsGroup.hidden = false;

  const candidateSkills = getCandidateSkills();
  const hasProfile = candidateSkills.length > 0;
  const candidateSet = new Set(
    candidateSkills.map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')),
  );

  const matched = [];
  const missing = [];
  for (const skill of skills) {
    const norm = skill.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (candidateSet.has(norm)) matched.push(skill);
    else missing.push(skill);
  }

  state.skillMatch = hasProfile ? { matched: matched.length, total: skills.length } : null;
  if (elements.skillsProfileHint) elements.skillsProfileHint.hidden = hasProfile;
  if (!hasProfile) {
    matched.length = 0;
    missing.length = 0;
  }
  if (elements.matchedSkillsGroup) {
    elements.matchedSkillsGroup.hidden = matched.length === 0;
    for (const skill of matched) {
      const item = document.createElement('span');
      item.className = 'skill matched';
      item.textContent = skill;
      elements.matchedSkills.append(item);
    }
  }

  if (elements.missingSkillsGroup) {
    elements.missingSkillsGroup.hidden = missing.length === 0;
    const practice = learnUrlAvailable(learnSkillUrl('x'));
    for (const skill of missing) {
      const item = document.createElement(practice ? 'button' : 'span');
      item.className = 'skill missing';
      item.textContent = skill;
      if (practice) {
        item.type = 'button';
        item.title = `Look up ${skill} in the LinearBits Tech Encyclopedia`;
        item.addEventListener('click', () =>
          extensionApi.tabs.create({ url: learnSkillUrl(skill) }).catch?.(() => {}),
        );
      }
      elements.missingSkills.append(item);
    }
  }

  const total = skills.length;
  const pct = total ? Math.round((matched.length / total) * 100) : 0;
  if (elements.skillsMatchBadge) {
    elements.skillsMatchBadge.textContent = hasProfile
      ? `${matched.length}/${total} on profile`
      : `${total} skill${total === 1 ? '' : 's'}`;
    elements.skillsMatchBadge.className = `pill${hasProfile ? (pct >= 70 ? ' good' : pct >= 40 ? ' warn' : ' danger') : ''}`;
  }
  if (elements.skillMeter) {
    elements.skillMeter.hidden = !hasProfile;
    if (elements.skillMeterFill?.style) elements.skillMeterFill.style.width = `${pct}%`;
  }
  // Matched and missing chips already list every skill once a profile is known.
  if (hasProfile) return;

  for (const skill of skills.slice(0, 8)) {
    const item = document.createElement('span');
    item.className = 'skill';
    item.textContent = skill;
    elements.skills.append(item);
  }
  if (skills.length > 8) {
    const more = document.createElement('span');
    more.className = 'skill';
    more.textContent = `+${skills.length - 8}`;
    elements.skills.append(more);
  }
}

function renderPostingHealth(
  job,
  catalog = state.catalogKey === catalogIdentity(job) ? state.catalog : null,
) {
  if (!elements.postingHealthCard) return;
  elements.postingHealthCard.hidden = !plausibleJob(job);
  if (!plausibleJob(job)) return;
  const rating = kit.ratePosting(
    job,
    catalog || (state.settings?.connected ? { checking: true } : { disconnected: true }),
  );
  elements.postingHealthBadge.textContent = `${rating.score === null ? '—' : `${rating.score}/100`} · ${rating.label}`;
  elements.postingHealthBadge.className = `pill ${rating.level === 'high' ? 'danger' : rating.level === 'caution' ? 'warn' : rating.level === 'supported' ? 'good' : ''}`;
  elements.postingHealthSummary.textContent = `${rating.summary} ${rating.checked}/${rating.total} evidence areas covered.`;
  elements.postingHealthFlags.replaceChildren();
  const priority = { warning: 0, positive: 1, neutral: 2, unknown: 3 };
  for (const factor of [...rating.factors].sort((a, b) => priority[a.tone] - priority[b.tone])) {
    const row = document.createElement('li');
    row.className = 'rating-factor';
    row.dataset.tone = factor.tone;
    const title = document.createElement('strong');
    title.textContent = `${factor.tone === 'warning' ? '⚠ ' : factor.tone === 'positive' ? '✓ ' : ''}${factor.title}`;
    const detail = document.createElement('span');
    detail.textContent = factor.detail;
    const source = document.createElement('small');
    source.textContent = factor.source;
    row.append(title, detail, source);
    elements.postingHealthFlags.append(row);
  }
}

function renderPolicyRadar(job) {
  const policy = job?.insights?.policySignals;
  if (!elements.policyRadarCard) return;
  if (!job || !policy || typeof policy !== 'object') {
    elements.policyRadarCard.hidden = true;
    return;
  }
  elements.policyRadarCard.hidden = false;
  elements.policyRadarFacts.replaceChildren();
  const spLabel =
    policy.sponsorship === 'yes'
      ? 'Available'
      : policy.sponsorship === 'no'
        ? 'Not offered'
        : 'Unspecified';
  appendFact('Sponsorship', spLabel, elements.policyRadarFacts);
  if (policy.clearance && policy.clearance !== 'none') {
    appendFact('Clearance', policy.clearance.toUpperCase(), elements.policyRadarFacts);
  }
  if (policy.remoteRestriction) {
    appendFact('Location rule', policy.remoteRestriction, elements.policyRadarFacts);
  }
  const needsVisa = state.bootstrap?.profileSummary?.requiresSponsorship === true;
  const dealbreaker =
    (needsVisa && policy.sponsorship === 'no') ||
    (policy.clearance && policy.clearance !== 'none' && policy.citizenshipRequired);
  elements.policyRadarBadge.textContent = dealbreaker ? 'Mismatch Alert' : 'Clear';
  elements.policyRadarBadge.className = `pill ${dealbreaker ? 'danger' : 'good'}`;
  if (elements.policyRadarAlert) {
    elements.policyRadarAlert.hidden = !dealbreaker;
    elements.policyRadarAlert.textContent = dealbreaker
      ? 'This posting conflicts with your sponsorship or citizenship eligibility settings in Linear Job.'
      : '';
  }
}

function renderSalaryCard(job) {
  const breakdown = normalizeSalaryBreakdown(job?.insights?.salary || job?.salary);
  if (!breakdown || (!breakdown.raw && !breakdown.annual && !breakdown.hourly)) {
    elements.salaryCard.hidden = true;
    return;
  }
  elements.salaryCard.hidden = false;
  elements.salaryDisplay.textContent = breakdown.raw || breakdown.annual || breakdown.hourly;
  elements.salaryNormalized.textContent = breakdown.normalizedDetail || '';
  elements.salaryTransparency.textContent = breakdown.isDisclosed ? 'Disclosed' : 'Estimated';
  renderSalaryPeriod(job);
}

// null = show the pay exactly as posted until the user picks a period.
let salaryPeriod = null;

function renderSalaryPeriod(job) {
  const salary = job?.insights?.salary || job?.salary;
  const postedUnit = ['year', 'month', 'hour'].includes(String(salary?.unit || '').toLowerCase())
    ? String(salary.unit).toLowerCase()
    : 'year';
  const shownPeriod = salaryPeriod || postedUnit;
  const group = elements.salaryCard?.querySelector?.('.seg-mini');
  if (group) group.hidden = !kit.salaryInPeriod(salary, 'year');
  for (const button of group?.children || []) {
    const active = button.dataset?.period === shownPeriod;
    button.classList?.toggle('active', active);
    button.setAttribute?.('aria-pressed', String(active));
  }
  if (!salaryPeriod) return;
  const converted = kit.salaryInPeriod(salary, salaryPeriod);
  if (!converted) return;
  const currency = converted.currency || 'USD';
  const min = converted.min === null ? '' : compactMoney(converted.min, currency);
  const max = converted.max === null ? '' : compactMoney(converted.max, currency);
  const range = min && max && min !== max ? `${min}–${max}` : min || max;
  if (range) elements.salaryDisplay.textContent = `${range}${converted.suffix}`;
}

for (const button of elements.salaryCard?.querySelector?.('.seg-mini')?.children || []) {
  button.addEventListener('click', () => {
    salaryPeriod = button.dataset?.period || 'year';
    renderSalaryPeriod(state.job);
  });
}

const AVATAR_HUES = ['indigo', 'violet', 'teal', 'sky', 'fuchsia', 'emerald', 'orange', 'cyan'];

// A stable, bright initials avatar color per company name.
function companyHue(company) {
  let hash = 0;
  for (const char of cleanText(company, 60).toLowerCase())
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_HUES[hash % AVATAR_HUES.length];
}

function updateCompanyFavicon(job) {
  const domain =
    job?.companyDomain ||
    (job?.url
      ? (() => {
          try {
            return new URL(job.url).hostname.replace(/^www\./, '');
          } catch {
            return '';
          }
        })()
      : '');
  const words = cleanText(job?.company, 60)
    .split(/[\s&,.-]+/)
    .filter(Boolean);
  const initials = (
    words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] || 'L').slice(0, 2)
  ).toUpperCase();
  elements.companyAvatar.textContent = initials;
  const badge = elements.companyAvatar.parentElement;
  if (badge?.dataset) badge.dataset.hue = companyHue(job?.company);

  if (!domain || domain.includes('localhost') || domain.includes('127.0.0.1')) {
    elements.companyFavicon.hidden = true;
    elements.companyAvatar.hidden = false;
    return;
  }
  // Chrome's own favicon cache: the company domain never leaves the browser.
  // On a job board (LinkedIn, Greenhouse) the page icon is the board's, so the
  // colored initials stand in for the company instead.
  let pageHost = '';
  try {
    pageHost = new URL(job?.url || '').hostname.replace(/^www\./, '');
  } catch {
    // No page URL.
  }
  const boardPage = job?.companyDomain && pageHost && !pageHost.endsWith(job.companyDomain);
  if (boardPage) {
    elements.companyFavicon.hidden = true;
    elements.companyAvatar.hidden = false;
    return;
  }
  const pageUrl = job?.url || `https://${domain}/`;
  const faviconUrl = extensionApi?.runtime?.getURL?.(
    `/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=64`,
  );
  if (!faviconUrl) {
    elements.companyFavicon.hidden = true;
    elements.companyAvatar.hidden = false;
    return;
  }
  elements.companyFavicon.src = faviconUrl;
  elements.companyFavicon.hidden = false;
  elements.companyAvatar.hidden = true;
  elements.companyFavicon.onerror = () => {
    elements.companyFavicon.hidden = true;
    elements.companyAvatar.hidden = false;
  };
}

function renderDetectedContacts(job) {
  if (!elements.detectedContactsList) return;
  elements.detectedContactsList.replaceChildren();
  const contacts = Array.isArray(job?.contacts) ? job.contacts : [];
  for (const c of contacts) {
    const row = document.createElement('div');
    row.className = 'list-row';
    const copy = document.createElement('span');
    copy.textContent = [c.name, c.role, c.email].filter(Boolean).join(' · ');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-soft btn-sm';
    btn.textContent = 'Clip';
    btn.addEventListener('click', () => {
      elements.contactNameInput.value = c.name || '';
      elements.contactRoleInput.value = c.role || '';
      elements.contactEmailInput.value = c.email || '';
      elements.contactLinkedinInput.value = c.linkedinUrl || '';
      elements.clipContactBtn.click();
    });
    row.append(copy, btn);
    elements.detectedContactsList.append(row);
  }
}

function renderInsights(job) {
  const insights = normalizeInsights(job);
  const deadline = deadlineInfo(insights.validThrough);
  elements.insightFacts.replaceChildren();
  elements.signals.replaceChildren();

  appendFact('Type', insights.employmentTypes.join(' · '));
  appendFact('Workplace', insights.workplaceType);
  appendFact('Level', insights.seniority);
  appendFact('Salary', insights.salary);
  appendFact('Deadline', deadline?.dateLabel || '');
  appendFact(
    'Match',
    state.matchScore === null
      ? ''
      : `${state.matchScore}%${state.matchVerdict ? ` (${state.matchVerdict})` : ''}`,
  );

  elements.completenessGroup.hidden = insights.completeness === null;
  if (insights.completeness !== null) {
    elements.completeness.value = insights.completeness;
    elements.completenessText.textContent = `${insights.completeness}% complete`;
  }

  renderSkillsAndGaps(insights.skills);
  renderPostingHealth(job);
  renderPolicyRadar(job);
  renderDetectedContacts(job);

  elements.signalsGroup.hidden = insights.signals.length === 0;
  for (const signal of insights.signals) {
    const item = document.createElement('li');
    item.textContent = signal;
    elements.signals.append(item);
  }

  const factCount = elements.insightFacts.childElementCount;
  const hasInsights =
    factCount > 0 ||
    insights.completeness !== null ||
    insights.skills.length > 0 ||
    insights.signals.length > 0;
  elements.insightsPanel.hidden = !hasInsights;
  elements.insightsSummary.textContent = state.skillMatch
    ? `${state.skillMatch.matched}/${state.skillMatch.total} skills`
    : insights.skills.length
      ? `${insights.skills.length} skills`
      : insights.completeness !== null
        ? `${insights.completeness}% complete`
        : '';
  renderHeroChips(job, insights, deadline);
  renderFitRing();
  renderRoleEmptyState();
  if (elements.contactsSummary) {
    const count = Array.isArray(job?.contacts) ? job.contacts.length : 0;
    elements.contactsSummary.textContent = count ? `${count} found` : '';
  }

  // Upcoming deadlines live in the hero chips; the banner is kept for the last three days.
  elements.deadlineAlert.hidden = !(deadline?.warning && deadline.days <= 3);
  elements.deadlineAlert.textContent = deadline?.warning || '';
  elements.deadlineAlert.className = `deadline${deadline?.tone === 'danger' ? ' danger' : ''}`;

  if (insights.readingTime && elements.readTimeBadge) {
    elements.readTimeBadge.hidden = false;
    elements.readTimeBadge.textContent =
      insights.readingTime.display || `${insights.readingTime.minutes}m read`;
  } else if (elements.readTimeBadge) {
    elements.readTimeBadge.hidden = true;
  }

  if (insights.complexity && elements.complexityBadge) {
    elements.complexityBadge.hidden = false;
    const lvl = insights.complexity.level || 'Moderate';
    const cnt = insights.complexity.requirementsCount || 0;
    elements.complexityBadge.textContent = `${lvl} reqs${cnt ? ` (${cnt})` : ''}`;
  } else if (elements.complexityBadge) {
    elements.complexityBadge.hidden = true;
  }

  renderSalaryCard(job);
  renderCompanyResearch(job);
  updateCompanyFavicon(job);

  return deadline;
}

function nextActionDetails(deadline) {
  if (!state.job) {
    return {
      action: 'rescan',
      label: 'No job detected yet',
      hint: 'Rescan after the job page finishes loading.',
      button: 'Rescan',
    };
  }
  if (!state.settings.connected) {
    return {
      action: 'settings',
      label: 'Connect to sync safely',
      hint: 'Pair in 1 click or add a revocable connection token.',
      button: 'Connect',
    };
  }
  const deadlineHint =
    deadline?.days >= 0 && deadline.days <= 14
      ? ` ${deadline.days === 0 ? 'Due today.' : `${deadline.days} days left.`}`
      : '';
  if (deadline?.days < 0 && state.currentStatus === 'untracked') {
    return {
      action: 'rescan',
      label: 'Verify this posting',
      hint: 'Its listed closing date has passed. Rescan before saving it.',
      button: 'Rescan',
    };
  }
  if (state.currentStatus === 'untracked') {
    return {
      action: 'save',
      label: 'Save this role',
      hint: `Keep the source and status together.${deadlineHint}`,
      button: 'Save',
    };
  }
  if (state.currentStatus === 'saved') {
    return {
      action: 'applied',
      label: 'Mark it applied when finished',
      hint: `Update your pipeline after you submit.${deadlineHint}`,
      button: 'Mark applied',
    };
  }
  return {
    action: 'openApp',
    label: 'Review your application pipeline',
    hint: `This role is already recorded as ${statusLabel(state.currentStatus, false).toLowerCase()}.`,
    button: 'Open',
  };
}

function updateNextAction(deadline = deadlineInfo(normalizeInsights(state.job).validThrough)) {
  const details = nextActionDetails(deadline);
  state.nextAction = details.action;
  elements.nextLabel.textContent = details.label;
  elements.nextHint.textContent = details.hint;
  elements.nextAction.textContent = details.button;
  elements.nextAction.setAttribute('aria-label', details.label);
  elements.nextAction.disabled = state.busy || (!details.action && !state.job);
  const inline = details.action === 'save' || details.action === 'applied';
  elements.nextAction.hidden = inline;
  elements.save.classList.toggle('is-next', details.action === 'save');
  elements.applied.classList.toggle('is-next', details.action === 'applied');
}

function updateConnectionIndicator() {
  const connected = Boolean(state.settings?.connected);
  if (elements.connectionBadge) {
    elements.connectionBadge.setAttribute('data-connected', String(connected));
  }
  if (elements.connectionBadgeText) {
    elements.connectionBadgeText.textContent = connected ? 'Paired' : 'Unpaired';
  }
  if (elements.connectionSummary) {
    elements.connectionSummary.textContent = connected ? 'Paired' : 'Not paired';
  }
}

function syncControls() {
  if (elements.refreshTrackedJobs) {
    elements.refreshTrackedJobs.textContent = state.settings.refreshTrackedJobs ? 'On' : 'Off';
    elements.refreshTrackedJobs.setAttribute(
      'aria-checked',
      String(Boolean(state.settings.refreshTrackedJobs)),
    );
  }
  const hasJob = Boolean(state.job);
  const tracked = isTrackedStatus(state.currentStatus);
  if (elements.importAiApply) {
    elements.importAiApply.disabled =
      !hasJob ||
      state.busy ||
      !state.settings.connected ||
      (tracked && state.currentStatus !== 'saved');
  }
  elements.save.disabled = !hasJob || state.busy;
  elements.save.textContent = tracked ? 'Update job details' : 'Save to pipeline';
  elements.applied.disabled = !hasJob || state.busy || (tracked && state.currentStatus !== 'saved');
  elements.applied.textContent = state.currentStatus === 'applied' ? 'Applied' : 'Mark applied';
  if (elements.applied.dataset) {
    elements.applied.dataset.done = String(state.currentStatus === 'applied');
    elements.save.dataset.done = String(tracked);
  }
  if (elements.saveSnapshotBtn) elements.saveSnapshotBtn.disabled = !hasJob || state.busy;
  if (elements.undoFillBtn) elements.undoFillBtn.disabled = !hasJob || state.busy;
  if (elements.highlightJdBtn) elements.highlightJdBtn.disabled = !hasJob || state.busy;
  if (elements.copyLinkBtn) elements.copyLinkBtn.disabled = !hasJob || state.busy;
  elements.fill.disabled = !hasJob || state.busy;
  if (elements.previewFillBtn) elements.previewFillBtn.disabled = state.busy;
  elements.editJob.disabled = !hasJob || state.busy;
  elements.copySummary.disabled = !hasJob || state.busy;
  if (elements.openPitch) elements.openPitch.disabled = !hasJob || state.busy;
  elements.rescan.disabled = state.busy;
  elements.clearRecent.disabled = state.busy || state.recentJobs.length === 0;
  elements.tracking.disabled =
    !hasJob || state.busy || (state.tracking && !state.canDisableTracking);
  elements.tracking.textContent = state.tracking
    ? state.canDisableTracking
      ? 'Disable submit detection'
      : 'Submit detection enabled'
    : 'Enable submit detection';

  if (elements.statusSelect) {
    elements.statusSelect.value = state.currentStatus || 'untracked';
    if (elements.statusSelect.dataset)
      elements.statusSelect.dataset.status = state.currentStatus || 'untracked';
    elements.statusSelect.disabled = !hasJob || state.busy;
  }

  updateConnectionIndicator();
  updateNextAction();
}

function render(result = {}) {
  if (Object.prototype.hasOwnProperty.call(result, 'settings') && result.settings)
    state.settings = result.settings;
  if (Object.prototype.hasOwnProperty.call(result, 'job')) state.job = result.job;
  if (typeof result.tracking === 'boolean') state.tracking = result.tracking;
  if (result.capabilities && typeof result.capabilities.disableTracking === 'boolean') {
    state.canDisableTracking = result.capabilities.disableTracking;
  } else if (typeof result.canDisableTracking === 'boolean') {
    state.canDisableTracking = result.canDisableTracking;
  }
  const hasStatus = Object.prototype.hasOwnProperty.call(result, 'status');
  const status = hasStatus
    ? typeof result.status === 'string'
      ? {
          status: result.status,
          queued: Boolean(result.queued),
          matchScore: result.matchScore,
          matchVerdict: result.matchVerdict,
        }
      : result.status || { status: 'untracked' }
    : { status: state.currentStatus, queued: state.queued };
  state.currentStatus = status.status || 'untracked';
  state.queued = Boolean(status.queued);
  if (hasStatus) {
    state.atsScored = false;
    state.atsEstimate = false;
    const score = Number(status.matchScore);
    state.matchScore = Number.isFinite(score) ? Math.round(score) : null;
    state.matchVerdict = typeof status.matchVerdict === 'string' ? status.matchVerdict : '';
  }
  if (Object.prototype.hasOwnProperty.call(result, 'outboxCount')) {
    state.outboxCount = Math.max(0, Number(result.outboxCount) || 0);
  }

  const job = state.job;
  elements.role.classList.remove('skeleton');
  elements.role.textContent = job
    ? cleanText(job.title, 160) || 'Job details not recognized'
    : 'No job on this page';
  elements.company.textContent = job ? cleanText(job.company, 160) || 'Company not detected' : '';
  elements.location.textContent = cleanText(job?.location, 160);
  elements.source.textContent = job?.source
    ? `${job.ats === 'generic' ? 'Web page' : cleanText(job.ats, 40)} · ${cleanText(job.source, 180)}`
    : '';
  elements.jobStatus.textContent = statusLabel(state.currentStatus, state.queued);
  elements.jobStatus.className = `pill ${state.queued ? 'queued' : state.currentStatus || 'untracked'}`;
  const deadline = renderInsights(job);
  syncControls();
  updateNextAction(deadline);

  elements.apiBase.value = state.settings.apiBase;
  elements.appBase.value = state.settings.appBase;
  elements.connectionToken.placeholder = state.settings.connected
    ? 'Connected — paste a new token to replace it'
    : 'Paste a token generated by Linear Job';
  elements.outbox.hidden = state.outboxCount === 0;
  elements.outbox.textContent = state.outboxCount ? String(state.outboxCount) : '';
  elements.outbox.title = state.outboxCount
    ? `${state.outboxCount} update${state.outboxCount === 1 ? '' : 's'} queued for retry.`
    : '';
  elements.outbox.setAttribute('aria-label', elements.outbox.title || 'No queued updates');
  if (elements.outboxSummary) {
    elements.outboxSummary.textContent = state.outboxCount
      ? `${state.outboxCount} waiting`
      : 'Synced';
  }

  renderPostStrip(job);
  if (job) {
    checkDuplicate(job);
    loadCatalogMatch(job).catch(() => {});
    loadBestResumeRecommendation(job).catch(() => {});
    loadJobNotesTags(job);
    loadActiveReminder(job).catch(() => {});
  } else {
    elements.duplicateAlert.hidden = true;
    hideCatalog();
    if (elements.resumeFitHint) {
      elements.resumeFitHint.hidden = true;
      elements.resumeFitHint.textContent = '';
    }
  }

  if (status.offline && state.settings.connected)
    setStatus(status.error || 'Showing locally cached status.', 'warn');
  else if (!state.settings.connected)
    setStatus('Connect with a token to sync this job.', 'warn', { quiet: true });
  else setStatus('Ready.', 'ok');
}

async function send(action, payload = {}) {
  const response = await extensionApi.runtime.sendMessage({ action, ...payload });
  if (!response?.ok)
    throw new Error(response?.error || 'The extension could not complete that action.');
  return response;
}

function originPattern(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported URL');
    return `${url.origin}/*`;
  } catch {
    throw new Error('A valid HTTP or HTTPS URL is required.');
  }
}

function serviceBase(rawUrl) {
  const url = new URL(rawUrl);
  const loopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error('Linear Job service URLs must use HTTPS outside local development.');
  }
  return url.origin + url.pathname.replace(/\/+$/, '');
}

async function requestOrigins(rawUrls) {
  const origins = [...new Set(rawUrls.filter(Boolean).map(originPattern))];
  if (!origins.length) return true;
  const missing = [];
  for (const origin of origins) {
    if (!(await extensionApi.permissions.contains({ origins: [origin] }))) missing.push(origin);
  }
  if (!missing.length) return true;
  const granted = await extensionApi.permissions.request({ origins: missing });
  if (!granted) throw new Error('Site access is required for this action.');
  return true;
}

async function withBusy(message, task) {
  if (state.busy) return null;
  state.busy = true;
  elements.popupMain.setAttribute('aria-busy', 'true');
  setStatus(message);
  for (const id of busyControlIds) {
    if (elements[id]) elements[id].disabled = true;
  }
  try {
    const result = await task();
    setStatus(result?.message || 'Done.', result?.kind || 'ok', { action: result?.action || null });
    return result;
  } catch (error) {
    setStatus(error?.message || String(error), 'err');
    return null;
  } finally {
    state.busy = false;
    elements.popupMain.setAttribute('aria-busy', 'false');
    elements.connect.disabled = false;
    elements.clearToken.disabled = false;
    elements.retry.disabled = false;
    elements.applyEdits.disabled = false;
    syncControls();
    if (tabRefreshPending) refreshForActiveTab();
  }
}

async function ensureTracking() {
  const pageUrl = state.job?.url || state.job?.canonicalUrl;
  const urls = [pageUrl, ...(state.job?.embeddedAtsOrigins || [])];
  await requestOrigins(urls);
  return send('enableTracking', { urls });
}

async function storageGet(key) {
  const storage = extensionApi?.storage?.local;
  if (!storage) return {};
  try {
    const result = storage.get(key);
    if (result?.then) return await result;
  } catch {
    // Fall through to callback-based Chromium storage.
  }
  return new Promise((resolve, reject) => {
    storage.get(key, (result) => {
      const error = extensionApi.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(result || {});
    });
  });
}

async function storageSet(value) {
  const storage = extensionApi?.storage?.local;
  if (!storage) return;
  try {
    const result = storage.set(value);
    if (result?.then) {
      await result;
      return;
    }
  } catch {
    // Fall through to callback-based Chromium storage.
  }
  await new Promise((resolve, reject) => {
    storage.set(value, () => {
      const error = extensionApi.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

async function storageRemove(key) {
  const storage = extensionApi?.storage?.local;
  if (!storage) return;
  try {
    const result = storage.remove(key);
    if (result?.then) {
      await result;
      return;
    }
  } catch {
    // Fall through to callback-based Chromium storage.
  }
  await new Promise((resolve, reject) => {
    storage.remove(key, () => {
      const error = extensionApi.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve();
    });
  });
}

function recentIdentity(job) {
  return job.url || `${job.title.toLowerCase()}|${job.company.toLowerCase()}`;
}

function recentSnapshot(job) {
  const url = sanitizeJobUrl(job?.canonicalUrl || job?.url || job?.source);
  if (!url) return null;
  return {
    title: cleanText(job?.title, 160) || 'Untitled role',
    company: cleanText(job?.company, 160) || 'Unknown company',
    location: cleanText(job?.location, 120),
    status: job?.status || state.currentStatus || 'untracked',
    url,
    visitedAt: Date.now(),
  };
}

function relativeVisitTime(value) {
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - Number(value || 0)) / 60_000));
  if (elapsedMinutes < 1) return 'now';
  if (elapsedMinutes < 60) return `${elapsedMinutes}m`;
  const hours = Math.floor(elapsedMinutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function filterRecentJobs() {
  const term = recentSearchTerm.toLowerCase();
  return state.recentJobs.filter((job) => {
    const matchSearch =
      !term ||
      job.title.toLowerCase().includes(term) ||
      job.company.toLowerCase().includes(term) ||
      (job.location && job.location.toLowerCase().includes(term));
    const matchStatus =
      recentStatusFilter === 'all' ||
      (job.status || 'untracked').toLowerCase() === recentStatusFilter.toLowerCase();
    return matchSearch && matchStatus;
  });
}

function renderRecentJobs() {
  elements.recentJobs.replaceChildren();
  const visible = filterRecentJobs();
  visible.forEach((job, index) => {
    const item = document.createElement('li');
    item.className = 'recent-item';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'recent-open';
    open.dataset.recentIndex = String(index);
    open.setAttribute('aria-label', `Open ${job.title} at ${job.company}`);
    const title = document.createElement('strong');
    title.textContent = job.title;
    const meta = document.createElement('span');
    meta.textContent = [job.company, job.location].filter(Boolean).join(' · ');
    open.append(title, meta);

    const metaCol = document.createElement('div');
    metaCol.className = 'recent-meta-col';
    if (job.status && job.status !== 'untracked') {
      const statusPill = document.createElement('span');
      statusPill.className = `pill ${job.status}`;
      statusPill.textContent = statusLabel(job.status, false);
      metaCol.append(statusPill);
    }
    const time = document.createElement('span');
    time.className = 'recent-time';
    time.textContent = relativeVisitTime(job.visitedAt);
    time.setAttribute('aria-label', `visited ${time.textContent} ago`);
    metaCol.append(time);

    item.append(open, metaCol);
    elements.recentJobs.append(item);
  });
  elements.recentCount.textContent = String(visible.length);
  elements.recentEmpty.hidden = visible.length > 0;
  elements.clearRecent.disabled = state.recentJobs.length === 0;
}

async function loadRecentJobs() {
  const stored = await storageGet(RECENT_JOBS_KEY);
  const jobs = Array.isArray(stored?.[RECENT_JOBS_KEY]) ? stored[RECENT_JOBS_KEY] : [];
  state.recentJobs = jobs
    .filter((job) => job && typeof job === 'object' && sanitizeJobUrl(job.url))
    .map((job) => ({
      title: cleanText(job.title, 160) || 'Untitled role',
      company: cleanText(job.company, 160) || 'Unknown company',
      location: cleanText(job.location, 120),
      status: cleanText(job.status, 40) || 'untracked',
      url: sanitizeJobUrl(job.url),
      visitedAt: safeNumber(job.visitedAt) || Date.now(),
    }))
    .slice(0, MAX_RECENT_JOBS);
  renderRecentJobs();
}

async function recordRecentJob(job) {
  const snapshot = recentSnapshot(job);
  if (!snapshot) return;
  const identity = recentIdentity(snapshot);
  state.recentJobs = [
    snapshot,
    ...state.recentJobs.filter((recent) => recentIdentity(recent) !== identity),
  ].slice(0, MAX_RECENT_JOBS);
  renderRecentJobs();
  await storageSet({ [RECENT_JOBS_KEY]: state.recentJobs });
}

async function openApp(subpath = '') {
  const base = serviceBase(elements.appBase.value.trim() || state.settings.appBase);
  await extensionApi.tabs.create({ url: `${base}${subpath}` });
}

async function writeClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // User gesture fallback.
    }
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Copy failed. Select the job details and try again.');
}

function setEditorOpen(open) {
  state.editorOpen = Boolean(open && state.job);
  state.editorJobKey = state.editorOpen ? currentJobKey() : '';
  elements.jobEditor.hidden = !state.editorOpen;
  elements.editJob.setAttribute('aria-expanded', String(state.editorOpen));
  elements.editJobLabel.textContent = state.editorOpen ? 'Close' : 'Edit';
  if (!state.editorOpen) return;
  elements.editTitle.value = cleanText(state.job.title, 160);
  elements.editCompany.value = cleanText(state.job.company, 160);
  elements.editLocation.value = cleanText(state.job.location, 160);
  elements.editTitle.focus();
}

function toggleShortcutHelp(force) {
  const open = typeof force === 'boolean' ? force : !elements.shortcutHelp.open;
  elements.shortcutHelp.hidden = !open;
  elements.shortcutHelp.open = open;
  elements.helpToggle.setAttribute('aria-expanded', String(open));
  elements.helpToggle.setAttribute(
    'aria-label',
    open ? 'Hide keyboard shortcuts' : 'Show keyboard shortcuts',
  );
  if (open) elements.shortcutHelpSummary.focus();
}

function generatePitches(job) {
  const profileSkills = getCandidateSkills();
  return kit.generatePitches(job, { profileSkills: profileSkills.length ? profileSkills : null });
}

function togglePitchDrawer() {
  state.pitchOpen = !state.pitchOpen;
  elements.pitchDrawer.hidden = !state.pitchOpen;
  if (!state.pitchOpen || !state.job) return;
  const pitches = generatePitches(state.job);
  elements.pitchInMail.textContent = pitches.inMail;
  elements.pitchElevator.textContent = pitches.elevator;
  elements.pitchSalary.textContent = pitches.salary;
  if (elements.pitchReferral) elements.pitchReferral.textContent = pitches.referral;
  if (elements.pitchThanks) elements.pitchThanks.textContent = pitches.thanks;
}

function isTypingTarget(target) {
  if (!target) return false;
  const tagName = String(target.tagName || '').toUpperCase();
  return (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(tagName) ||
    Boolean(target.isContentEditable) ||
    Boolean(target.closest?.('[contenteditable="true"]'))
  );
}

function clickIfEnabled(element) {
  if (element && !element.disabled && !element.hidden) element.click();
}

async function checkDuplicate(job) {
  if (!job?.title || !job?.company) {
    elements.duplicateAlert.hidden = true;
    return;
  }
  try {
    const res = await send('checkDuplicate', { job });
    if (res?.duplicate && res.existingJob) {
      elements.duplicateAlert.hidden = false;
      const ex = res.existingJob;
      elements.duplicateAlert.textContent = `Previously tracked: "${ex.title}" at ${ex.company} (${statusLabel(ex.status, false)}).`;
    } else {
      elements.duplicateAlert.hidden = true;
    }
  } catch {
    elements.duplicateAlert.hidden = true;
  }
}

function plausibleJob(job) {
  if (!job || !cleanText(job.title, 160)) return false;
  const confidence = Number(job.detection?.confidence);
  return !(Number.isFinite(confidence) && confidence < 0.5);
}

function renderPostStrip(job) {
  const strip = elements.postStrip;
  if (!strip) return;
  const post = job?.post && typeof job.post === 'object' ? job.post : null;
  const author = cleanText(post?.author, 120);
  if (!post || !author) {
    strip.hidden = true;
    return;
  }
  strip.hidden = false;
  const words = author.split(/\s+/).filter(Boolean);
  elements.postAvatar.textContent = (
    words.length > 1 ? `${words[0][0]}${words.at(-1)[0]}` : author.slice(0, 2)
  ).toUpperCase();
  elements.postAuthor.textContent = author;
  elements.postHeadline.textContent = [
    cleanText(post.authorHeadline, 140),
    cleanText(post.postedAgo, 30),
  ]
    .filter(Boolean)
    .join(' · ');
  const postUrl = sanitizeJobUrl(post.url || '');
  elements.postOpen.hidden = !postUrl;
  if (postUrl) elements.postOpen.href = postUrl;
  const roles = (Array.isArray(post.roles) ? post.roles : [])
    .map((role) => cleanText(typeof role === 'string' ? role : role?.title, 90))
    .filter(Boolean)
    .slice(0, 5);
  elements.postRoles.replaceChildren();
  elements.postRoles.hidden = roles.length < 2;
  if (roles.length < 2) return;
  for (const role of roles) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'post-role';
    chip.textContent = role;
    chip.setAttribute('aria-pressed', String(role === cleanText(job.title, 90)));
    chip.addEventListener('click', () => {
      if (!state.job || role === state.job.title) return;
      state.job = { ...state.job, title: role, catalogJobId: '' };
      render({ job: state.job });
      setStatus(`Switched to ${role}.`, 'ok', { quiet: true });
    });
    elements.postRoles.append(chip);
  }
}

let catalogRequestId = 0;
let jobFitRequestId = 0;
let jobFitKey = '';

// The page identity a catalog answer (and any link made from it) belongs to.
function catalogIdentity(job) {
  return [
    cleanText(job?.canonicalUrl || job?.url, 400),
    cleanText(job?.applyUrl, 2000),
    cleanText(job?.title, 160).toLowerCase(),
    cleanText(job?.company, 160).toLowerCase(),
    cleanText(job?.location, 160).toLowerCase(),
  ].join('|');
}

function hideCatalog() {
  catalogRequestId += 1;
  jobFitRequestId += 1;
  jobFitKey = '';
  state.jobFit = null;
  state.catalog = null;
  state.catalogKey = '';
  if (elements.catalogMatch) elements.catalogMatch.hidden = true;
}

function renderCatalogAndFit(result, job, { force = false } = {}) {
  const key = JSON.stringify([
    catalogIdentity(job),
    cleanText(job?.description || job?.jd, 12000),
    job?.ats,
    job?.externalId,
  ]);
  if (!result || result.disconnected || result.unavailable || result.offline || (!force && jobFitKey === key)) {
    renderCatalog(result, job);
    return;
  }
  const requestId = ++jobFitRequestId;
  jobFitKey = key;
  state.jobFit = null;
  renderCatalog(result, job);
  void send('jobFit', { job, force })
    .then((fit) => {
      if (requestId !== jobFitRequestId) return;
      if (!fit || fit.offline || fit.unavailable) {
        jobFitKey = '';
        return;
      }
      state.jobFit = fit;
      renderCatalog(result, job);
    })
    .catch(() => {
      if (requestId === jobFitRequestId) jobFitKey = '';
    });
}

async function loadCatalogMatch(job, { force = false } = {}) {
  if (!elements.catalogMatch) return;
  if (!plausibleJob(job)) {
    hideCatalog();
    return;
  }
  const key = catalogIdentity(job);
  // A link made for another title/company/location (before a correction or a
  // role switch) must not ride along with this save.
  if (state.job?.catalogJobId && state.job.catalogFor !== key) {
    state.job = { ...state.job, catalogJobId: '', catalogFor: '' };
  }
  // Re-renders after a save or stage change keep the answer they already have.
  if (!force && state.catalog && state.catalogKey === key && state.settings.connected) {
    renderCatalogAndFit(state.catalog, job);
    return;
  }
  const requestId = ++catalogRequestId;
  jobFitRequestId += 1;
  jobFitKey = '';
  state.jobFit = null;
  if (!state.settings.connected) {
    state.catalogKey = '';
    renderCatalog({ disconnected: true }, job);
    return;
  }
  elements.catalogMatch.hidden = false;
  elements.catalogMatch.dataset.state = 'checking';
  elements.catalogTitle.textContent = 'Checking our jobs database…';
  renderPostingHealth(job, { checking: true });
  elements.catalogHint.textContent = cleanText(job.company, 80)
    ? `Looking for ${cleanText(job.company, 80)} · ${cleanText(job.title, 80)}`
    : '';
  for (const key of [
    'catalogOpen',
    'catalogFacts',
    'catalogCandidates',
    'catalogMore',
    'catalogCapture',
  ])
    elements[key].hidden = true;
  let result;
  try {
    result = await send('catalogMatch', { job, force });
  } catch {
    result = { offline: true };
  }
  if (requestId !== catalogRequestId) return;
  state.catalogKey = result && !result.offline ? key : '';
  renderCatalogAndFit(result, job, { force });
}

function catalogFactChip(text, kind = '') {
  const chip = document.createElement('span');
  chip.className = `catalog-fact${kind ? ` ${kind}` : ''}`;
  chip.textContent = text;
  return chip;
}

function catalogSalary(job) {
  const min = safeNumber(job?.salaryMin);
  const max = safeNumber(job?.salaryMax);
  if (min === null && max === null) return '';
  const currency = cleanText(job.salaryCurrency, 3) || 'USD';
  const range = [min, max]
    .filter((value) => value !== null)
    .map((value) => formatMoney(value, currency))
    .join('–');
  const period = cleanText(job.salaryPeriod, 12).toLowerCase();
  return period && period !== 'year' && period !== 'annual' ? `${range}/${period}` : range;
}

function linkCatalogJob(id, label) {
  if (!state.job || !id) return;
  state.job = { ...state.job, catalogJobId: id, catalogFor: catalogIdentity(state.job) };
  setStatus(
    isTrackedStatus(state.currentStatus)
      ? `Linked to ${label}. It applies on your next save or stage change.`
      : `Linked to ${label}. Save to add it to your pipeline.`,
    'ok',
  );
}

function renderCatalog(result, job) {
  const card = elements.catalogMatch;
  const summary = kit.catalogSummary(result);
  state.catalog = result && typeof result === 'object' ? result : null;
  renderPostingHealth(job, result);
  if (summary.state === 'hidden') {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  card.dataset.state = summary.closed ? 'possible' : summary.state;
  elements.catalogTitle.textContent = summary.title;
  elements.catalogHint.textContent = summary.hint;
  const matchJob = result?.job && typeof result.job === 'object' ? result.job : null;
  const matchId = cleanText(matchJob?.id, 64);
  const confident = summary.state === 'matched' && matchId;
  if (confident && state.job && !state.job.catalogJobId) {
    state.job = { ...state.job, catalogJobId: matchId, catalogFor: catalogIdentity(state.job) };
  }

  elements.catalogOpen.hidden = !matchId || summary.state !== 'matched';
  elements.catalogOpen.onclick = matchId
    ? () => openApp(`/search?job=${encodeURIComponent(matchId)}`).catch(() => {})
    : null;

  const facts = elements.catalogFacts;
  facts.replaceChildren();
  if (confident) {
    const pageInsights = normalizeInsights(job);
    const salary = catalogSalary(matchJob);
    if (salary && !pageInsights.salary) facts.append(catalogFactChip(salary, 'is-new'));
    const mode = cleanText(matchJob.workMode, 24);
    if (mode && !pageInsights.workplaceType) facts.append(catalogFactChip(mode, 'is-new'));
    const seniority = cleanText(matchJob.seniority, 24);
    if (seniority && !pageInsights.seniority) facts.append(catalogFactChip(seniority, 'is-new'));
    const source = cleanText(matchJob.source, 24);
    if (source) facts.append(catalogFactChip(`via ${source}`));
    const applyUrl = summary.closed ? '' : sanitizeJobUrl(matchJob.applyUrl || '');
    const here = sanitizeJobUrl(job?.canonicalUrl || job?.url || '');
    if (applyUrl && applyUrl !== here) {
      const link = document.createElement('a');
      link.className = 'catalog-fact is-link';
      link.href = applyUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Employer apply page ↗';
      facts.append(link);
    }
  }
  const fit = state.jobFit;
  if (fit && typeof fit === 'object') {
    if (fit.matched && typeof fit.score === 'number') {
      facts.append(catalogFactChip(`Fit ${Math.round(fit.score)}%`, 'is-new'));
    }
    if (fit.recommendedResumeTitle) {
      facts.append(catalogFactChip(`Best résumé: ${cleanText(fit.recommendedResumeTitle, 40)}`));
    }
    if (Number(fit.warmContactsCount) > 0) {
      facts.append(
        catalogFactChip(
          fit.warmContactsCount === 1
            ? '1 warm referral'
            : `${fit.warmContactsCount} warm referrals`,
          'is-new',
        ),
      );
    }
    if (fit.reapplyConflict) {
      const days = Number(fit.reapplyConflict.daysRemaining || 0);
      facts.append(
        catalogFactChip(
          days > 0 ? `Re-apply cooldown: ${days}d left` : 'Recently applied to employer',
        ),
      );
    }
    if (Array.isArray(fit.missingSkills) && fit.missingSkills.length > 0) {
      facts.append(catalogFactChip(`Gaps: ${fit.missingSkills.slice(0, 3).join(', ')}`));
    }
  }
  facts.hidden = facts.childElementCount === 0;

  const list = elements.catalogCandidates;
  list.replaceChildren();
  const candidates =
    summary.state === 'possible'
      ? (Array.isArray(result?.candidates) && result.candidates.length
          ? result.candidates
          : matchJob
            ? [matchJob]
            : []
        ).slice(0, 3)
      : [];
  const linkButtons = [];
  for (const candidate of candidates) {
    const id = cleanText(candidate?.id, 64);
    if (!id) continue;
    const item = document.createElement('li');
    const copy = document.createElement('span');
    copy.className = 'catalog-cand';
    const name = document.createElement('strong');
    name.textContent = cleanText(candidate.title, 120) || 'Untitled role';
    const meta = document.createElement('span');
    meta.textContent = [cleanText(candidate.location, 60), kit.agoLabel(candidate.postedAt)]
      .filter(Boolean)
      .join(' · ');
    copy.append(name, meta);
    const use = document.createElement('button');
    use.type = 'button';
    use.className = 'btn btn-xs';
    const linked = () => state.job?.catalogJobId === id;
    use.textContent = linked() ? 'Linked' : 'Link';
    use.setAttribute('aria-pressed', String(linked()));
    use.addEventListener('click', () => {
      linkCatalogJob(id, cleanText(candidate.title, 80) || 'that job');
      for (const button of linkButtons) {
        button.textContent = 'Link';
        button.setAttribute('aria-pressed', 'false');
      }
      use.textContent = 'Linked';
      use.setAttribute('aria-pressed', 'true');
    });
    linkButtons.push(use);
    item.append(copy, use);
    list.append(item);
  }
  list.hidden = list.childElementCount === 0;

  const roles = elements.catalogRoles;
  roles.replaceChildren();
  const companyRoles = Array.isArray(result?.companyRoles) ? result.companyRoles.slice(0, 4) : [];
  for (const role of companyRoles) {
    const id = cleanText(role?.id, 64);
    const title = cleanText(role?.title, 80);
    if (!id || !title) continue;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'catalog-role';
    chip.textContent = title;
    chip.title = [title, cleanText(role.location, 60), kit.agoLabel(role.postedAt)]
      .filter(Boolean)
      .join(' · ');
    chip.addEventListener('click', () =>
      openApp(`/search?job=${encodeURIComponent(id)}`).catch(() => {}),
    );
    roles.append(chip);
  }
  const companyName = cleanText(result?.company?.name, 60) || cleanText(job?.company, 60);
  elements.catalogMoreSummary.textContent =
    summary.companyLine && summary.state !== 'new'
      ? summary.companyLine
      : `More open roles at ${companyName || 'this company'}`;
  elements.catalogMore.hidden = roles.childElementCount === 0;

  const fields = kit.capturedFields(job);
  const capture = elements.catalogCapture;
  capture.hidden = summary.state === 'offline' || fields.length < 3;
  if (!capture.hidden) {
    capture.textContent = `${fields.length} fields ready to save: ${fields.slice(0, 7).join(', ')}${
      fields.length > 7 ? '…' : ''
    }`;
    capture.title = fields.join(', ');
  }
}

let notesLoadRevision = 0;
let notesEditRevision = 0;
let displayedNotesKey = '';
const notesDrafts = new Map();

async function loadJobNotesTags(job) {
  if (!job) return;
  const key = job.canonicalUrl || job.url;
  const revision = ++notesLoadRevision;
  const editRevision = notesEditRevision;
  if (key !== displayedNotesKey) {
    displayedNotesKey = key;
    const draft = notesDrafts.get(key);
    elements.candidateNotes.value = draft?.notes || '';
    currentTags = draft?.tags ? [...draft.tags] : [];
    elements.notesSavedIndicator.textContent = draft ? 'Unsaved' : '';
    renderTags();
  }
  if (notesDrafts.has(key)) return;
  try {
    const res = await send('getNotesTags', { key });
    if (
      revision !== notesLoadRevision ||
      editRevision !== notesEditRevision ||
      key !== (state.job?.canonicalUrl || state.job?.url)
    )
      return;
    elements.candidateNotes.value = res.notes || '';
    currentTags = Array.isArray(res.tags) ? res.tags : [];
    renderTags();
  } catch {
    // Ignore initial error.
  }
}

function renderTags() {
  elements.tagsList.replaceChildren();
  currentTags.forEach((tag, idx) => {
    const pill = document.createElement('span');
    pill.className = 'tag-pill';
    pill.textContent = tag.startsWith('#') ? tag : `#${tag}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', `Remove tag ${tag}`);
    del.addEventListener('click', () => {
      currentTags.splice(idx, 1);
      renderTags();
      queueSaveNotesTags();
    });
    pill.append(del);
    elements.tagsList.append(pill);
  });
  for (const chip of elements.quickTags?.children || []) {
    chip.hidden = currentTags.includes(chip.dataset?.tag);
  }
}

function queueSaveNotesTags() {
  const revision = ++notesEditRevision;
  const key = state.job ? state.job.canonicalUrl || state.job.url : '';
  if (!key) return;
  clearTimeout(pendingNotesSaves.get(key)?.timer);
  elements.notesSavedIndicator.textContent = 'Saving…';
  elements.notesSavedIndicator.className = 'saved-indicator saving';
  // The key, notes, and tags are read now: by the time the timer fires the
  // side panel may already show another tab's job.
  const notes = elements.candidateNotes.value.trim();
  const tags = [...currentTags];
  const draft = { notes, tags };
  notesDrafts.set(key, draft);
  const save = async () => {
    pendingNotesSaves.delete(key);
    let saved = false;
    try {
      await send('saveNotesTags', { key, notes, tags });
      saved = true;
      if (notesDrafts.get(key) === draft) notesDrafts.delete(key);
    } catch {
      // Keep the draft in the current panel for another edit or save.
    }
    if (revision !== notesEditRevision || key !== (state.job?.canonicalUrl || state.job?.url))
      return;
    elements.notesSavedIndicator.textContent = saved ? 'Saved' : 'Unsaved';
    elements.notesSavedIndicator.className = saved
      ? 'saved-indicator saved'
      : 'saved-indicator unsaved';
  };
  pendingNotesSaves.set(key, { timer: setTimeout(save, 600), save });
}

function flushPendingNotesSaves() {
  for (const { timer, save } of pendingNotesSaves.values()) {
    clearTimeout(timer);
    void save();
  }
}

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function generateIcsCalendar(job, notes) {
  const pad = (n) => String(n).padStart(2, '0');
  const formatUtcDate = (d) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

  const now = new Date();
  const validThrough = job?.insights?.validThrough || job?.validThrough;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanText(validThrough, 20));
  // A date-only deadline means that local day, not UTC midnight (the evening
  // before in the Americas); schedule it for 9:00 local time.
  let eventDate = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 9)
    : validThrough
      ? new Date(validThrough)
      : null;
  if (!eventDate || Number.isNaN(eventDate.getTime())) {
    eventDate = new Date(now.getTime() + 7 * 86_400_000);
  }
  const startDate = formatUtcDate(eventDate);
  const endDate = formatUtcDate(new Date(eventDate.getTime() + 3600_000));
  const createdDate = formatUtcDate(now);
  const uid = `linear-job-${Date.now()}-${Math.random().toString(36).slice(2, 9)}@${new URL(learnOrigin()).hostname}`;
  const summary = escapeIcsText(
    `Follow up: ${cleanText(job?.title, 80) || 'Job'} at ${cleanText(job?.company, 80) || 'Company'}`,
  );
  const description = [
    escapeIcsText(`Role: ${cleanText(job?.title, 120)}`),
    escapeIcsText(`Company: ${cleanText(job?.company, 120)}`),
    escapeIcsText(`Location: ${cleanText(job?.location, 120)}`),
    escapeIcsText(`URL: ${job?.canonicalUrl || job?.url || ''}`),
    notes ? `Notes:\\n${escapeIcsText(cleanText(notes, 500))}` : '',
  ]
    .filter(Boolean)
    .join('\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Job Companion//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${createdDate}`,
    `DTSTART:${startDate}`,
    `DTEND:${endDate}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `URL:${job?.canonicalUrl || job?.url || ''}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

function downloadFile(filename, content, mimeType = 'text/plain') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBase64File(filename, base64, mimeType = 'application/pdf') {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  downloadFile(filename, bytes, mimeType);
}

async function loadCustomRules() {
  try {
    const res = await send('getCustomFieldRules');
    const rules = Array.isArray(res.rules) ? res.rules : [];
    renderCustomRules(rules);
  } catch {}
}

function renderCustomRules(rules) {
  elements.customRulesList.replaceChildren();
  if (elements.customRulesCount)
    elements.customRulesCount.textContent = rules.length ? String(rules.length) : '';
  if (!rules.length) {
    const empty = document.createElement('div');
    empty.className = 'note';
    empty.textContent = 'No custom field overrides configured.';
    elements.customRulesList.append(empty);
    return;
  }
  for (const rule of rules) {
    const row = document.createElement('div');
    row.className = 'custom-rule-row';
    const info = document.createElement('span');
    info.textContent = `${rule.selector} → ${rule.role}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn-icon-del';
    del.textContent = '×';
    del.title = 'Delete rule';
    del.addEventListener('click', async () => {
      await send('deleteCustomFieldRule', { id: rule.id });
      await loadCustomRules();
      setStatus('Custom rule deleted.', 'ok');
    });
    row.append(info, del);
    elements.customRulesList.append(row);
  }
}

async function loadOutboxDetails() {
  try {
    const res = await send('getOutboxDetails');
    const items = Array.isArray(res.items) ? res.items : [];
    renderOutboxDetails(items);
  } catch {}
}

function renderOutboxDetails(items) {
  elements.outboxItemsList.replaceChildren();
  if (elements.outboxSummary)
    elements.outboxSummary.textContent = items.length ? `${items.length} waiting` : 'Synced';
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'note';
    empty.textContent = 'Outbox is empty. All updates are synced.';
    elements.outboxItemsList.append(empty);
    return;
  }
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'outbox-item-row';
    const text = document.createElement('span');
    const title = item.title || item.payload?.job?.title || item.kind || 'Job update';
    text.textContent = `${title} (${item.attempts || item.retryCount || 0} attempts)`;
    const actions = document.createElement('div');
    actions.className = 'btn-row';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn btn-sm';
    retryBtn.textContent = 'Retry';
    retryBtn.addEventListener('click', async () => {
      await send('retryOutboxItem', { id: item.id });
      await loadOutboxDetails();
      setStatus('Queued item for immediate retry.', 'ok');
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-sm';
    del.textContent = 'Delete';
    del.addEventListener('click', async () => {
      await send('deleteOutboxItem', { id: item.id });
      await loadOutboxDetails();
      setStatus('Outbox item removed.', 'ok');
    });
    actions.append(retryBtn, del);
    row.append(text, actions);
    elements.outboxItemsList.append(row);
  }
}

let themeChoice = 'system';
let appTheme = '';

async function initTheme() {
  const stored = await storageGet(['linearJobTheme', APP_THEME_KEY, ACCENT_KEY]);
  appTheme = ['light', 'dark'].includes(stored?.[APP_THEME_KEY]) ? stored[APP_THEME_KEY] : '';
  applyTheme(stored?.linearJobTheme || 'system');
  applyAccent(stored?.[ACCENT_KEY]);
  document.documentElement?.removeAttribute?.('data-theme-pending');
}

// "system" is shown as Auto: it follows the LinearBits app theme once the web
// app has reported one over the bridge, and the OS before that.
function applyTheme(theme) {
  themeChoice = theme === 'dark' || theme === 'light' ? theme : 'system';
  const resolved = themeChoice === 'system' ? appTheme : themeChoice;
  const root = document.documentElement;
  if (!root) return;
  const meta =
    typeof document.querySelector === 'function'
      ? document.querySelector('meta[name="color-scheme"]')
      : null;
  if (resolved === 'dark') {
    root.setAttribute('data-theme', 'dark');
    if (root.style) root.style.colorScheme = 'dark';
    if (meta) meta.content = 'dark';
  } else if (resolved === 'light') {
    root.setAttribute('data-theme', 'light');
    if (root.style) root.style.colorScheme = 'light';
    if (meta) meta.content = 'light';
  } else {
    if (root.removeAttribute) root.removeAttribute('data-theme');
    else if (root.attributes) delete root.attributes['data-theme'];
    if (root.style) root.style.colorScheme = 'light dark';
    if (meta) meta.content = 'light dark';
  }
  try {
    if (typeof localStorage !== 'undefined') {
      if (themeChoice === 'system') localStorage.removeItem('linearJobTheme');
      else localStorage.setItem('linearJobTheme', themeChoice);
      if (appTheme) localStorage.setItem(APP_THEME_KEY, appTheme);
    }
  } catch {
    // Ignore restricted localStorage.
  }
  renderAppearance();
}

function themeName(theme) {
  return theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto';
}

async function setThemeChoice(theme) {
  applyTheme(theme);
  await storageSet({ linearJobTheme: themeChoice });
  setStatus(
    themeChoice === 'system' && appTheme
      ? `Theme: Auto (matching LinearBits ${appTheme}).`
      : `Theme: ${themeName(themeChoice)}.`,
    'ok',
  );
}

async function cycleTheme() {
  const next = themeChoice === 'system' ? 'dark' : themeChoice === 'dark' ? 'light' : 'system';
  await setThemeChoice(next);
}

let accentChoice = 'brand';

function applyAccent(accent) {
  accentChoice = kit.isAccent(accent) ? accent : 'brand';
  const root = document.documentElement;
  if (root?.dataset) root.dataset.accent = accentChoice;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(ACCENT_KEY, accentChoice);
  } catch {
    // Ignore restricted localStorage.
  }
  renderAppearance();
}

function renderAppearance() {
  // Radio-group keys: arrows move the choice and focus, like native radios.
  // Bound once: this runs on every accent change.
  if (elements.accentPicker && !elements.accentPicker.dataset.keysBound) {
    elements.accentPicker.dataset.keysBound = 'true';
    elements.accentPicker.addEventListener('keydown', (event) => {
      const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      const step = keys[event.key];
      if (!step) return;
      event.preventDefault();
      const ids = kit.ACCENTS.map((accent) => accent.id);
      const next = ids[(ids.indexOf(accentChoice) + step + ids.length) % ids.length];
      applyAccent(next);
      storageSet({ [ACCENT_KEY]: next }).catch(() => {});
      [...elements.accentPicker.children].find((el) => el.dataset?.accentChoice === next)?.focus();
    });
  }

  for (const button of elements.themeSeg?.children || []) {
    const active = button.dataset?.themeChoice === themeChoice;
    button.classList?.toggle('active', active);
    button.setAttribute?.('aria-pressed', String(active));
  }
  if (elements.accentPicker && !elements.accentPicker.childElementCount) {
    for (const accent of kit.ACCENTS) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'swatch';
      swatch.dataset.accentChoice = accent.id;
      swatch.setAttribute('role', 'radio');
      swatch.setAttribute('aria-label', accent.label);
      swatch.title = accent.label;
      swatch.addEventListener('click', () => {
        applyAccent(accent.id);
        storageSet({ [ACCENT_KEY]: accent.id }).catch(() => {});
        setStatus(`Accent: ${accent.label}.`, 'ok');
      });
      elements.accentPicker.append(swatch);
    }
  }
  for (const swatch of elements.accentPicker?.children || []) {
    const active = swatch.dataset?.accentChoice === accentChoice;
    swatch.setAttribute?.('aria-checked', String(active));
    swatch.tabIndex = active ? 0 : -1;
  }
  if (elements.appearanceSummary) {
    const accent = kit.ACCENTS.find((item) => item.id === accentChoice);
    elements.appearanceSummary.textContent = `${themeName(themeChoice)} · ${accent?.label || ''}`;
  }
}

for (const button of elements.themeSeg?.children || []) {
  button.addEventListener('click', () =>
    setThemeChoice(button.dataset?.themeChoice || 'system').catch(() => {}),
  );
}

// The side panel stays open while the web app reports theme changes.
// The popup and side panel can be open together, and an account switch swaps
// account-scoped keys underneath them; keep both in step with storage.
extensionApi?.storage?.onChanged?.addListener?.((changes, area) => {
  if (area !== 'local' || !changes) return;
  if (changes[APP_THEME_KEY]) {
    const next = changes[APP_THEME_KEY].newValue;
    appTheme = next === 'light' || next === 'dark' ? next : '';
    if (themeChoice === 'system') applyTheme('system');
  }
  if (changes[SNIPPETS_KEY]) loadSnippets().catch(() => {});
  if (changes[ACTIVITY_KEY] || changes[WEEKLY_GOAL_KEY] || changes.linearJobReminders) {
    loadWeeklyGoal()
      .then(() => renderToday())
      .catch(() => {});
  }
});

// Any handler that fails without its own error path still tells the user.
globalThis.addEventListener?.('unhandledrejection', (event) => {
  const message = event?.reason?.message || String(event?.reason || '');
  if (!message) return;
  event.preventDefault?.();
  setStatus(message, 'err');
});

// --- F2: Résumé Switcher & Instant Download ---------------------------------
let resumeLoadSequence = 0;
let resumeRecommendSeq = 0;
let resumeRecommendKey = '';

function selectedResumeSelection() {
  const raw = String(elements.resumeSelect?.value || state.activeResumeId || '').trim();
  if (!raw) return {};
  const [resumeId, resumeVariantId] = raw.includes('::') ? raw.split('::', 2) : [raw, ''];
  return {
    ...(resumeId ? { resumeId } : {}),
    ...(resumeVariantId ? { resumeVariantId } : {}),
  };
}

async function loadBestResumeRecommendation(job) {
  if (!state.settings.connected || !job || !elements.resumeFitHint) return;
  const key = catalogIdentity(job);
  if (!key || key === resumeRecommendKey) return;
  resumeRecommendKey = key;
  const seq = ++resumeRecommendSeq;
  try {
    const res = await send('recommendResumes', { job });
    if (seq !== resumeRecommendSeq || !res?.recommendedResumeId) return;
    const top = Array.isArray(res.recommendations) ? res.recommendations[0] : null;
    if (!top) {
      elements.resumeFitHint.hidden = true;
      return;
    }
    const roleLabel = top.roleName ? ` (${cleanText(top.roleName, 36)})` : '';
    const scoreLabel = typeof top.score === 'number' && top.score > 0 ? ` · ${top.score}% fit` : '';
    elements.resumeFitHint.textContent = `Best fit: ${cleanText(top.title, 48)}${roleLabel}${scoreLabel}`;
    elements.resumeFitHint.hidden = false;
    if (
      elements.resumeSelect &&
      Array.from(elements.resumeSelect.options).some((o) => o.value === top.resumeId)
    ) {
      elements.resumeSelect.value = top.resumeId;
      if (elements.resumeSummary) elements.resumeSummary.textContent = cleanText(top.title, 28);
    }
  } catch {
    if (seq === resumeRecommendSeq && elements.resumeFitHint) {
      elements.resumeFitHint.hidden = true;
    }
  }
}

async function loadResumes() {
  const sequence = ++resumeLoadSequence;
  if (!state.settings.connected || !elements.resumeSelect) return;
  const res = await send('listResumes');
  if (sequence !== resumeLoadSequence) return;
  if (elements.resumeSummary) elements.resumeSummary.textContent = '';
  const items = Array.isArray(res.items) ? res.items : [];
  state.resumes = items;
  state.activeResumeId = res.activeResumeId || '';
  const activeVariantId = res.activeResumeVariantId || '';
  elements.resumeSelect.replaceChildren();
  if (!items.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No uploaded résumés yet — create one in Linear Job';
    elements.resumeSelect.append(opt);
    return;
  }
  for (const item of items) {
    const originalFilename = cleanText(item.originalFilename || '', 72);
    const sourceLabel = /^(resume|seed)\.txt$/i.test(originalFilename) ? '' : originalFilename;
    const baseLabel =
      cleanText(item.name || '', 72) || cleanText(item.title || '', 72) || sourceLabel || 'Résumé';
    const opt = document.createElement('option');
    opt.value = item.id;
    const isAct = !activeVariantId && (item.id === state.activeResumeId || item.isActive);
    opt.textContent = `${baseLabel}${isAct ? ' (Active)' : ''}`;
    if (isAct) {
      opt.selected = true;
      if (elements.resumeSummary) elements.resumeSummary.textContent = cleanText(baseLabel, 28);
    }
    elements.resumeSelect.append(opt);

    const variants = Array.isArray(item.variants) ? item.variants : [];
    for (const v of variants) {
      if (!v || !v.id) continue;
      const vOpt = document.createElement('option');
      vOpt.value = `${item.id}::${v.id}`;
      const vAct = item.id === state.activeResumeId && v.id === activeVariantId;
      const vTitle = cleanText(
        v.title || v.targetRole || v.targetCompany || 'Tailored Variant',
        68,
      );
      vOpt.textContent = `↳ ${vTitle}${vAct ? ' (Active)' : ''}`;
      if (vAct) {
        vOpt.selected = true;
        if (elements.resumeSummary) elements.resumeSummary.textContent = cleanText(vTitle, 28);
      }
      elements.resumeSelect.append(vOpt);
    }
  }
}

elements.setActiveResumeBtn?.addEventListener('click', () =>
  withBusy('Switching active résumé…', async () => {
    const resumeId = elements.resumeSelect?.value;
    if (!resumeId) throw new Error('Choose a résumé variant first.');
    const res = await send('setActiveResume', { resumeId });
    state.activeResumeId = res.activeResumeId || resumeId;
    if (state.job && state.catalog) renderCatalogAndFit(state.catalog, state.job, { force: true });
    await loadResumes().catch(() => {});
    return { message: 'Active résumé updated across autofill and AI Apply.', kind: 'ok' };
  }),
);

async function triggerResumeDownload(format) {
  const resumeId = elements.resumeSelect?.value || state.activeResumeId;
  if (!resumeId) {
    setStatus('Select or upload a résumé in Linear Job first.', 'warn');
    return;
  }
  await withBusy(`Downloading ${format.toUpperCase()} résumé…`, async () => {
    const file = await send('downloadResumeFile', { resumeId, format });
    downloadBase64File(file.filename || `Resume.${format}`, file.base64, file.mimeType);
    return { message: `Downloaded ${file.filename || 'résumé'}.`, kind: 'ok' };
  });
}

elements.downloadResumePdfBtn?.addEventListener('click', () => triggerResumeDownload('pdf'));
elements.downloadResumeDocxBtn?.addEventListener('click', () => triggerResumeDownload('docx'));
elements.refreshPostingRating?.addEventListener('click', () => {
  if (state.job) loadCatalogMatch(state.job, { force: true }).catch(() => {});
});

elements.tailorResumeBtn?.addEventListener('click', () => {
  const resumeId = (elements.resumeSelect?.value || state.activeResumeId || '').split('::')[0];
  openApp(resumeId ? `/resumes?view=editor&resume=${encodeURIComponent(resumeId)}` : '/resumes');
});

// --- F3: Server-Backed ATS Score & Keyword Gap ------------------------------
elements.runAtsScoreBtn?.addEventListener('click', () =>
  withBusy('Scoring JD against your active résumé…', async () => {
    if (!state.job) throw new Error('Inspect a job page first.');
    const res = await send('scoreAts', {
      job: state.job,
      resumeId: elements.resumeSelect?.value || state.activeResumeId,
    });
    const raw = res.overallScore ?? res.score;
    if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) {
      throw new Error(
        res.reason ||
          'Linear Job could not score this posting. Connect your account or open a posting that lists its skills.',
      );
    }
    const score = Math.round(Number(raw));
    const estimate = res.source === 'local-fallback';
    state.matchScore = score;
    state.atsScored = true;
    state.atsEstimate = estimate;
    state.matchVerdict = cleanText(res.verdict, 24);
    elements.atsScoreBadge.textContent = estimate
      ? `${score}% · estimate`
      : `${score}% · ${res.verdict || 'Scored'}`;
    elements.atsScoreBadge.className = `pill ${score >= 75 ? 'good' : score >= 50 ? 'warn' : 'danger'}`;
    elements.atsScoreSummary.textContent =
      res.summary ||
      (estimate
        ? `Estimated from the skills on your profile (${(res.matchedKeywords || []).length} matched, ${(res.missingKeywords || []).length} missing). The Linear Job ATS score was unavailable.`
        : `Matched ${(res.matchedKeywords || []).length} keywords · ${(res.missingKeywords || []).length} gaps (${res.source || 'server'}).`);

    elements.atsMatchedList.replaceChildren();
    for (const kw of (res.matchedKeywords || []).slice(0, 12)) {
      const chip = document.createElement('span');
      chip.className = 'skill matched';
      chip.textContent = kw;
      elements.atsMatchedList.append(chip);
    }
    elements.atsMissingList.replaceChildren();
    for (const kw of (res.missingKeywords || []).slice(0, 12)) {
      const chip = document.createElement('span');
      chip.className = 'skill missing';
      chip.textContent = kw;
      elements.atsMissingList.append(chip);
    }
    elements.atsSuggestionsList.replaceChildren();
    for (const tip of (res.suggestions || []).slice(0, 4)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      li.textContent = cleanText(tip, 220);
      elements.atsSuggestionsList.append(li);
    }
    renderInsights(state.job);
    return { message: `ATS score: ${score}% (${res.verdict || 'complete'}).`, kind: 'ok' };
  }),
);

// --- F4: AI Tailored Cover Letter Generator (with optional LanguageModel) ---
async function maybeRefineWithBrowserPromptApi(draft, job, tone) {
  try {
    const lm = globalThis.LanguageModel;
    if (!lm || typeof lm.availability !== 'function' || typeof lm.create !== 'function') {
      return null;
    }
    const avail = await lm.availability();
    if (avail !== 'available') return null;
    const session = await lm.create({
      systemPrompt:
        'You write concise, credible, metric-grounded software engineering cover letters with zero clichés.',
    });
    try {
      const refined = await session.prompt(
        `Refine this ${tone} cover letter for ${job?.title || 'the role'} at ${job?.company || 'the company'} in under 190 words:\n\n${draft}`,
      );
      return typeof refined === 'string' && refined.trim() ? refined.trim() : null;
    } finally {
      session.destroy?.();
    }
  } catch {
    return null;
  }
}

elements.generateCoverLetterBtn?.addEventListener('click', () =>
  withBusy('Generating tailored cover letter…', async () => {
    if (!state.job) throw new Error('Inspect a job page first.');
    const tone = elements.coverLetterTone?.value || 'confident';
    const res = await send('generateCoverLetter', {
      job: state.job,
      tone,
      resumeId: elements.resumeSelect?.value || state.activeResumeId,
    });
    let content = res.content || '';
    let sourceLabel = res.source || 'server';
    if (sourceLabel === 'template-fallback') {
      const localAi = await maybeRefineWithBrowserPromptApi(content, state.job, tone);
      if (localAi) {
        content = localAi;
        sourceLabel = 'chrome-ai';
      }
    }
    elements.coverLetterOutput.value = content;
    updateWritingCounters();
    if (elements.coverLetterSourceBadge) {
      elements.coverLetterSourceBadge.hidden = false;
      elements.coverLetterSourceBadge.textContent = sourceLabel;
    }
    return { message: 'Cover letter ready and synced.', kind: 'ok' };
  }),
);

elements.copyCoverLetterBtn?.addEventListener('click', async () => {
  const text = elements.coverLetterOutput?.value?.trim();
  if (!text) {
    setStatus('Generate or type a cover letter first.', 'warn');
    return;
  }
  await writeClipboard(text);
  setStatus('Cover letter copied to clipboard.', 'ok');
});

// --- F5: Smart Field Answer Copilot & Vault Sync ----------------------------
elements.suggestAnswerBtn?.addEventListener('click', () =>
  withBusy('Drafting screening answer…', async () => {
    const question = elements.answerQuestionInput?.value?.trim();
    if (!question) throw new Error('Enter a screening question to draft an answer.');
    const res = await send('suggestAnswer', { question, job: state.job || {} });
    if (!res.answer) throw new Error('No grounded answer is available. Enter your own answer.');
    elements.answerDraftOutput.value = res.answer || '';
    updateWritingCounters();
    if (elements.answerSourceBadge) {
      elements.answerSourceBadge.hidden = false;
      elements.answerSourceBadge.textContent = res.source || 'vault';
    }
    return { message: `Answer drafted (${res.source || 'vault'}).`, kind: 'ok' };
  }),
);

elements.copyAnswerBtn?.addEventListener('click', async () => {
  const text = elements.answerDraftOutput?.value?.trim();
  if (!text) return;
  await writeClipboard(text);
  setStatus('Answer copied to clipboard.', 'ok');
});

elements.saveAnswerLibraryBtn?.addEventListener('click', () =>
  withBusy('Saving Q&A to your Linear Job vault…', async () => {
    const question = elements.answerQuestionInput?.value?.trim();
    const answer = elements.answerDraftOutput?.value?.trim();
    if (!question || !answer) throw new Error('Both question and answer are required.');
    await send('saveAnswer', { question, answer, category: 'screening' });
    return { message: 'Saved to your Linear Job Answer Library.', kind: 'ok' };
  }),
);

// --- F19: Apply-Inbox Alias & Verification Code HUD -------------------------
async function loadInboxSummary() {
  if (!elements.inboxItemsList) return;
  try {
    const res = await send('getInboxSummary');
    if (elements.inboxAddressText) {
      elements.inboxAddressText.textContent =
        res.address || 'Configure your @apply alias in Linear Job';
    }
    if (elements.inboxUnreadBadge) {
      elements.inboxUnreadBadge.textContent = `${res.unreadCount || 0} unread`;
      elements.inboxUnreadBadge.className = `pill ${res.unreadCount > 0 ? 'saved' : ''}`;
    }
    elements.inboxItemsList.replaceChildren();
    const items = Array.isArray(res.items) ? res.items : [];
    for (const item of items.slice(0, 5)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      const left = document.createElement('span');
      left.textContent = cleanText(item.subject || item.fromAddress || 'Verification message', 72);
      const actions = document.createElement('div');
      actions.className = 'btn-row';
      if (item.code) {
        const codeChip = document.createElement('span');
        codeChip.className = 'code-chip';
        codeChip.textContent = item.code;
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-sm';
        copyBtn.textContent = 'Copy OTP';
        copyBtn.addEventListener('click', async () => {
          await writeClipboard(item.code);
          setStatus(`Copied verification code ${item.code}.`, 'ok');
        });
        actions.append(codeChip, copyBtn);
      }
      if (item.verificationLink) {
        let safeVerificationUrl = '';
        try {
          const parsedLink = new URL(String(item.verificationLink));
          if (parsedLink.protocol === 'https:' || parsedLink.protocol === 'http:') {
            safeVerificationUrl = parsedLink.href;
          }
        } catch {
          // Reject malformed or non-HTTP(S) schemes.
        }
        if (safeVerificationUrl) {
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-sm';
          openBtn.textContent = 'Verify';
          openBtn.addEventListener('click', () => {
            extensionApi.tabs.create({ url: safeVerificationUrl });
          });
          actions.append(openBtn);
        }
      }
      li.append(left, actions);
      elements.inboxItemsList.append(li);
    }
  } catch {
    // Ignore offline inbox fetch errors.
  }
}

elements.refreshInboxBtn?.addEventListener('click', () => loadInboxSummary());
elements.copyInboxAddressBtn?.addEventListener('click', async () => {
  const addr = elements.inboxAddressText?.textContent?.trim();
  if (addr && addr.includes('@')) {
    await writeClipboard(addr);
    setStatus('Apply-Inbox address copied.', 'ok');
  }
});

// --- F7, F8, F9 & F17: Intel, Company Dossier, Contacts & Learn Bridge ------
async function loadIntelAndPrep() {
  const job = state.job || {};
  const loadingKey = currentJobKey();
  intelLoadedFor = loadingKey;
  const [intelRes, prepRes] = await Promise.all([
    send('getIntel', { job }).catch(() => null),
    send('getLearnPrep', { job }).catch(() => null),
  ]);
  // The side panel moved to another tab's job while this was loading.
  if (currentJobKey() !== loadingKey) return;

  if (intelRes) {
    const bench = intelRes.salaryBenchmark;
    if (bench && (bench.median || bench.p25 || bench.p75)) {
      elements.marketBenchmarkStats.hidden = false;
      const cur = bench.currency || 'USD';
      elements.benchP25.textContent = formatMoney(bench.p25, cur) || '--';
      elements.benchMedian.textContent = formatMoney(bench.median, cur) || '--';
      elements.benchP75.textContent = formatMoney(bench.p75, cur) || '--';
      elements.marketBenchmarkHint.textContent = `Based on ${bench.sampleSize || 1}+ matching roles (${bench.source || 'Linear Job market index'}).`;
      if (elements.paySummary && !compactSalary(job)) {
        elements.paySummary.textContent = `Median ${formatMoney(bench.median, cur) || '--'}`;
      }
    } else {
      elements.marketBenchmarkStats.hidden = true;
      elements.marketBenchmarkHint.textContent = job.title
        ? 'No matching salary cohort samples yet for this exact title.'
        : 'Open a job page to compute P25 / Median / P75 market compensation.';
    }

    const dossier = intelRes.companyIntel || intelRes.company;
    elements.companyDossierFacts.replaceChildren();
    elements.companyPriorList.replaceChildren();
    if (dossier) {
      const openRoles =
        dossier.openRolesCount ??
        dossier.openRoles ??
        dossier.openCount ??
        dossier.openJobs ??
        dossier.activeJobCount ??
        0;
      elements.companyOpenRolesBadge.textContent = `${openRoles} open roles`;
      elements.companyDossierSummary.textContent =
        dossier.description ||
        dossier.summary ||
        `${dossier.name || job.company || 'Employer'} hiring footprint in Linear Job.`;
      if (dossier.name) appendFact('Employer', dossier.name, elements.companyDossierFacts);
      if (dossier.industry) appendFact('Industry', dossier.industry, elements.companyDossierFacts);
      if (typeof dossier.remoteShare === 'number') {
        const pct =
          dossier.remoteShare > 0 && dossier.remoteShare <= 1
            ? Math.round(dossier.remoteShare * 100)
            : Math.round(dossier.remoteShare);
        appendFact('Remote share', `${pct}%`, elements.companyDossierFacts);
      } else if (dossier.remotePolicy) {
        appendFact('Remote policy', dossier.remotePolicy, elements.companyDossierFacts);
      }
      if (Array.isArray(dossier.topRoles) && dossier.topRoles.length) {
        appendFact(
          'Top roles',
          dossier.topRoles.slice(0, 3).join(', '),
          elements.companyDossierFacts,
        );
      }
      if (dossier.domain) appendFact('Domain', dossier.domain, elements.companyDossierFacts);
    }
    const rawPriors = [
      ...(Array.isArray(intelRes.priorApplications) ? intelRes.priorApplications : []),
      ...(Array.isArray(intelRes.localMatches) ? intelRes.localMatches : []),
    ];
    const seenPriorKeys = new Set();
    const priors = [];
    for (const p of rawPriors) {
      const labelTitle = cleanText(p.title || p.jobTitle, 70);
      if (!labelTitle) continue;
      const dedupeKey = `${labelTitle.toLowerCase()}::${String(p.status || '').toLowerCase()}`;
      if (seenPriorKeys.has(dedupeKey)) continue;
      seenPriorKeys.add(dedupeKey);
      priors.push({ labelTitle, status: p.status });
    }
    for (const p of priors.slice(0, 4)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      li.textContent = `${p.labelTitle} · ${statusLabel(p.status, false)}`;
      elements.companyPriorList.append(li);
    }
  }

  if (job.company && state.settings.connected) {
    send('listContacts', { company: job.company })
      .then((res) => renderSavedContacts(res.items || []))
      .catch(() => {});
  }

  if (prepRes?.plan) {
    state.learnPlan = prepRes.plan;
    renderLearnPrep(prepRes.plan);
  }
}

function renderSavedContacts(items) {
  if (!elements.savedContactsList) return;
  elements.savedContactsList.replaceChildren();
  for (const c of items.slice(0, 5)) {
    const li = document.createElement('li');
    li.className = 'list-row';
    li.textContent = [c.fullName || c.name, c.role, c.companyName || c.company, c.email]
      .filter(Boolean)
      .join(' · ');
    elements.savedContactsList.append(li);
  }
}

elements.clipContactBtn?.addEventListener('click', () =>
  withBusy('Saving contact to Linear Job CRM…', async () => {
    const name = elements.contactNameInput?.value?.trim();
    if (!name) throw new Error('Enter a contact name first.');
    await send('clipContact', {
      name,
      role: elements.contactRoleInput?.value?.trim(),
      company: state.job?.company || '',
      email: elements.contactEmailInput?.value?.trim(),
      linkedinUrl: elements.contactLinkedinInput?.value?.trim(),
      touchChannel: 'extension',
      touchSummary: state.job?.title
        ? `Clipped from ${state.job.title} posting`
        : 'Clipped via Chrome Companion',
    });
    elements.contactNameInput.value = '';
    elements.contactRoleInput.value = '';
    elements.contactEmailInput.value = '';
    elements.contactLinkedinInput.value = '';
    await loadIntelAndPrep();
    return { message: 'Contact saved & touch logged in CRM.', kind: 'ok' };
  }),
);

elements.refreshIntelBtn?.addEventListener('click', () => loadIntelAndPrep());

function renderLearnPrep(plan) {
  if (!elements.learnPrepCard || !plan) return;
  elements.learnRoleTrack.textContent = plan.roleTrack || 'Software Engineering';
  elements.learnSeniorityFocus.textContent = `${plan.seniorityLevel}: ${plan.seniorityFocus}`;

  const fillLinks = (listEl, entries) => {
    if (!listEl) return;
    listEl.replaceChildren();
    // Only Learn pages this user can open: flag-gated and admin-only surfaces drop out.
    const open = (entries || []).filter((entry) => learnUrlAvailable(entry?.url));
    listEl.hidden = open.length === 0;
    const eyebrow = listEl.previousElementSibling;
    if (eyebrow?.classList?.contains?.('eyebrow')) eyebrow.hidden = open.length === 0;
    for (const entry of open) {
      const li = document.createElement('li');
      li.className = 'list-row';
      const copy = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = entry.title;
      const sub = document.createElement('div');
      sub.className = 'subtext';
      sub.textContent = entry.why || entry.tag || '';
      copy.append(strong, sub);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.textContent = 'Practice';
      btn.addEventListener('click', () => extensionApi.tabs.create({ url: entry.url }));
      li.append(copy, btn);
      listEl.append(li);
    }
  };

  fillLinks(elements.learnPatternsList, plan.dsaPatterns);
  fillLinks(elements.learnTechList, plan.techModules);
  fillLinks(elements.learnRoomsList, plan.memoryRooms);
}

elements.openLearnMockBtn?.addEventListener('click', () => {
  const url = state.learnPlan?.links?.mockInterview || `${learnOrigin()}/interview`;
  extensionApi.tabs.create({ url });
});
elements.openLearnDojoBtn?.addEventListener('click', () => {
  const url = state.learnPlan?.links?.dojo || `${learnOrigin()}/learn/dojo`;
  extensionApi.tabs.create({ url });
});
elements.openLearnCompanyBtn?.addEventListener('click', () => {
  const url = state.learnPlan?.links?.companyPrep || `${learnOrigin()}/company-prep`;
  extensionApi.tabs.create({ url });
});

// --- F12, F13, F14 & F16: Feed Scanner, Dry-Run Preview, JD Lens, Snapshots -
elements.scanFeedBtn?.addEventListener('click', () =>
  withBusy('Scanning job board cards…', async () => {
    const res = await send('scanFeedCards');
    const cards = Array.isArray(res.cards) ? res.cards : [];
    state.feedCards = cards;
    elements.feedCardsList.replaceChildren();
    const untracked = cards.filter((c) => c.status === 'untracked');
    if (elements.batchSaveFeedBtn) {
      elements.batchSaveFeedBtn.hidden = untracked.length === 0;
      elements.batchSaveFeedBtn.textContent = `Save ${untracked.length} new`;
    }
    for (const card of cards.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      const span = document.createElement('span');
      span.textContent = `${cleanText(card.title, 54)} · ${cleanText(card.company || 'Board', 32)}`;
      const badge = document.createElement('span');
      badge.className = `pill ${card.status}`;
      badge.textContent = statusLabel(card.status, false);
      li.append(span, badge);
      elements.feedCardsList.append(li);
    }
    return {
      message: cards.length
        ? `Found ${cards.length} job cards (${cards.length - untracked.length} already tracked).`
        : 'No multi-card job feed detected on this page.',
      kind: cards.length ? 'ok' : 'warn',
    };
  }),
);

elements.batchSaveFeedBtn?.addEventListener('click', () =>
  withBusy('Batch-saving new roles to pipeline…', async () => {
    const untracked = state.feedCards.filter((c) => c.status === 'untracked');
    const res = await send('batchSaveJobs', { jobs: untracked });
    elements.batchSaveFeedBtn.hidden = true;
    return { message: `Saved ${res.savedCount || 0} roles to your pipeline.`, kind: 'ok' };
  }),
);

elements.previewFillBtn?.addEventListener('click', () =>
  withBusy('Simulating dry-run autofill…', async () => {
    await requestOrigins([state.settings.apiBase, ...(state.job?.embeddedAtsOrigins || [])]);
    const res = await send('previewAutofill');
    const preview = Array.isArray(res.preview) ? res.preview : [];
    state.autofillPreview = { tabId: res.tabId, tabUrl: res.tabUrl, fields: preview };
    elements.autofillPreviewMeta.textContent = preview.length
      ? `${preview.length} field${preview.length === 1 ? '' : 's'} ready${res.provider ? ` (${res.provider})` : ''}. Uncheck any field you want to skip.`
      : 'No empty matching application fields were detected on this page.';
    elements.autofillPreviewList.replaceChildren();
    preview.forEach((item, idx) => {
      const row = document.createElement('label');
      row.className = 'preview-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.id = `preview-cb-${idx}`;
      const copy = document.createElement('div');
      copy.className = 'preview-row-copy';
      const strong = document.createElement('strong');
      strong.textContent = `${item.label} (${item.strategy})`;
      const span = document.createElement('span');
      span.textContent = `→ ${cleanText(item.nextValue, 110)}`;
      copy.append(strong, span);
      row.append(cb, copy);
      elements.autofillPreviewList.append(row);
    });
    openModal(elements.autofillPreviewDialog);
    return {
      message: preview.length
        ? `Dry-run matched ${preview.length} field${preview.length === 1 ? '' : 's'}.`
        : 'No empty matching fields found.',
      kind: preview.length ? 'ok' : 'warn',
    };
  }),
);

elements.closePreviewDialogBtn?.addEventListener('click', () =>
  closeModal(elements.autofillPreviewDialog),
);

elements.selectAllPreviewBtn?.addEventListener('click', () => {
  const boxes = elements.autofillPreviewList?.children || [];
  let anyUnchecked = false;
  for (const row of boxes) {
    const cb = row.children?.[0];
    if (cb && !cb.checked) anyUnchecked = true;
  }
  for (const row of boxes) {
    const cb = row.children?.[0];
    if (cb) cb.checked = anyUnchecked;
  }
});

elements.confirmPreviewFillBtn?.addEventListener('click', async () => {
  const preview = state.autofillPreview;
  state.autofillPreview = null;
  const boxes = elements.autofillPreviewList.querySelectorAll('input[type="checkbox"]');
  const fields = preview?.fields
    .filter((_, index) => boxes[index]?.checked)
    .map(({ key, documentId, pageUrl }) => ({ key, documentId, pageUrl }));
  closeModal(elements.autofillPreviewDialog);
  if (!fields?.length) {
    setStatus('No fields selected for autofill.', 'warn');
    return;
  }
  await withBusy('Filling selected fields…', async () => {
    const res = await send('fillSelected', {
      tabId: preview.tabId,
      tabUrl: preview.tabUrl,
      fields,
    });
    const message = `Filled ${res.count || 0} selected fields.`;
    return res.skipped
      ? { message: `${message} Open a new preview for forms that changed.`, kind: 'warn' }
      : { message, kind: 'ok' };
  });
});

elements.undoFillBtn?.addEventListener('click', () =>
  withBusy('Reverting last autofill…', async () => {
    const res = await send('undoAutofill');
    return {
      message:
        res.restored > 0
          ? `Reverted ${res.restored} autofilled field${res.restored === 1 ? '' : 's'}.`
          : 'Nothing to undo on this page.',
      kind: res.restored > 0 ? 'ok' : 'warn',
    };
  }),
);

elements.highlightJdBtn?.addEventListener('click', () =>
  withBusy('Toggling in-page JD skill highlighter…', async () => {
    if (state.job?.url) await requestOrigins([state.job.url]);
    const res = await send('toggleHighlightKeywords', { job: state.job });
    return {
      message: res.highlighted
        ? `Highlighted ${res.count || 0} skill & policy terms on the page.`
        : 'Cleared JD highlights.',
      kind: 'ok',
    };
  }),
);

async function loadSnapshots() {
  if (!elements.snapshotsList) return;
  try {
    const res = await send('getSnapshots');
    const items = Array.isArray(res.items) ? res.items : [];
    elements.snapshotsList.replaceChildren();
    if (elements.snapshotsCount)
      elements.snapshotsCount.textContent = items.length ? String(items.length) : '';
    for (const snap of items.slice(0, 6)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      const label = document.createElement('span');
      label.textContent = `${cleanText(snap.title, 48)} · ${cleanText(snap.company, 32)}`;
      const actions = document.createElement('div');
      actions.className = 'btn-row';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-sm';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', async () => {
        await writeClipboard(snap.markdown || '');
        setStatus('Snapshot Markdown copied.', 'ok');
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-sm';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async () => {
        await send('deleteSnapshot', { id: snap.id });
        await loadSnapshots();
      });
      actions.append(copyBtn, delBtn);
      li.append(label, actions);
      elements.snapshotsList.append(li);
    }
  } catch {}
}

elements.saveSnapshotBtn?.addEventListener('click', () =>
  withBusy('Archiving offline JD snapshot…', async () => {
    if (!state.job) throw new Error('Inspect a job page first.');
    await send('saveSnapshot', { job: state.job });
    await loadSnapshots();
    return { message: 'JD archived to offline snapshot vault.', kind: 'ok' };
  }),
);

elements.copySnapshotBtn?.addEventListener('click', async () => {
  const md = state.job?.snapshotMarkdown || sanitizedJobSummary(state.job);
  if (!md) {
    setStatus('No job snapshot available to copy.', 'warn');
    return;
  }
  await writeClipboard(md);
  setStatus('Job Markdown copied to clipboard.', 'ok');
});

// --- F18: Synced Pipeline Tab -----------------------------------------------
let pipelineRequestRevision = 0;

async function loadSyncedPipeline() {
  if (!elements.pipelineList) return;
  const revision = ++pipelineRequestRevision;
  const q = elements.pipelineSearchInput?.value?.trim() || '';
  const status = elements.pipelineStatusFilter?.value || 'all';
  elements.pipelineList.setAttribute('aria-busy', 'true');
  try {
    const res = await send('listPipeline', { q, status, limit: 25 });
    if (revision !== pipelineRequestRevision) return;
    const items = Array.isArray(res.items) ? res.items : [];
    elements.pipelineCountBadge.textContent = String(res.total ?? items.length);
    elements.pipelineList.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('li');
      empty.className = 'note';
      empty.textContent = 'No matching applications in pipeline.';
      elements.pipelineList.append(empty);
      return;
    }
    for (const app of items.slice(0, 25)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'recent-open';
      const titleEl = document.createElement('strong');
      const roleTitle = app.jobTitle || app.title || app.job?.title || 'Untitled role';
      const companyLabel =
        app.jobCompany || app.companyName || app.company || app.job?.companyName || '';
      const locationLabel = app.capturedLocation || app.location || app.job?.location || '';
      titleEl.textContent = cleanText(roleTitle, 72);
      const subEl = document.createElement('span');
      subEl.textContent = [companyLabel, locationLabel].filter(Boolean).join(' · ');
      openBtn.append(titleEl, subEl);
      const targetUrl = sanitizeJobUrl(
        app.canonicalUrl || app.sourceUrl || app.jobUrl || app.url || app.job?.applyUrl || '',
      );
      if (targetUrl) {
        openBtn.addEventListener('click', () => extensionApi.tabs.create({ url: targetUrl }));
      } else {
        openBtn.disabled = true;
        openBtn.title = 'This application has no available job link.';
      }
      if (app.id && state.settings.connected) {
        const sel = document.createElement('select');
        sel.className = 'row-select';
        sel.setAttribute('aria-label', `Stage for ${cleanText(roleTitle, 60)}`);
        for (const st of ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn']) {
          const opt = document.createElement('option');
          opt.value = st;
          opt.textContent = STATUS_LABELS[st];
          if ((app.status || 'saved') === st) opt.selected = true;
          sel.append(opt);
        }
        sel.addEventListener('change', async () => {
          const previous = app.status || 'saved';
          const next = sel.value;
          sel.disabled = true;
          try {
            await send('patchApplication', { id: app.id, status: next });
            app.status = next;
            setStatus(
              `Updated ${cleanText(companyLabel || roleTitle, 40)} to ${STATUS_LABELS[sel.value]}.`,
              'ok',
            );
          } catch (error) {
            sel.value = previous;
            setStatus(error?.message || 'Could not update that application.', 'err');
          } finally {
            sel.disabled = false;
          }
        });
        li.append(openBtn, sel);
      } else {
        const pill = document.createElement('span');
        pill.className = `pill ${app.status || 'saved'}`;
        pill.textContent = statusLabel(app.status || 'saved', false);
        li.append(openBtn, pill);
      }
      elements.pipelineList.append(li);
    }
  } catch (error) {
    if (revision !== pipelineRequestRevision) return;
    const message = document.createElement('li');
    message.className = 'note';
    message.setAttribute('role', 'status');
    message.textContent = `${error?.message || 'Could not load the pipeline.'} Use Refresh to retry.`;
    elements.pipelineList.replaceChildren(message);
    elements.pipelineCountBadge.textContent = '—';
  } finally {
    if (revision === pipelineRequestRevision)
      elements.pipelineList.setAttribute('aria-busy', 'false');
  }
}

elements.refreshPipelineBtn?.addEventListener('click', () => loadSyncedPipeline());
elements.pipelineStatusFilter?.addEventListener('change', () => loadSyncedPipeline());
elements.pipelineSearchInput?.addEventListener('input', () => {
  pipelineRequestRevision += 1;
  clearTimeout(pipelineDebounceTimer);
  pipelineDebounceTimer = setTimeout(() => loadSyncedPipeline(), 260);
});

// --- F1 & F11: 1-Click Pairing & Overlay Controls ---------------------------
elements.pairFromWebBtn?.addEventListener('click', () =>
  openApp('/apply/settings?companion=pair#extension'),
);

async function loadOverlayPrefs() {
  try {
    const res = await send('getOverlayPrefs');
    if (res?.prefs) {
      state.overlayPrefs = res.prefs;
      if (elements.overlayPillToggle) {
        elements.overlayPillToggle.setAttribute('aria-checked', String(res.prefs.pillEnabled));
        elements.overlayPillToggle.textContent = res.prefs.pillEnabled ? 'On' : 'Off';
      }
      if (elements.snoozedDomainsNote) {
        const count = res.prefs.snoozedDomains?.length || 0;
        elements.snoozedDomainsNote.textContent = count
          ? `Snoozed on ${count} domain${count === 1 ? '' : 's'}: ${res.prefs.snoozedDomains.slice(0, 4).join(', ')}`
          : 'No domains snoozed.';
      }
    }
  } catch {}
}

elements.overlayPillToggle?.addEventListener('click', async () => {
  const next = !state.overlayPrefs.pillEnabled;
  const res = await send('setOverlayPrefs', { prefs: { pillEnabled: next } });
  if (res?.prefs) {
    state.overlayPrefs = res.prefs;
    elements.overlayPillToggle.setAttribute('aria-checked', String(next));
    elements.overlayPillToggle.textContent = next ? 'On' : 'Off';
    setStatus(`Floating companion pill ${next ? 'enabled' : 'disabled'}.`, 'ok');
  }
});

elements.clearSnoozedDomainsBtn?.addEventListener('click', async () => {
  await send('setOverlayPrefs', { prefs: { snoozedDomains: [] } });
  await loadOverlayPrefs();
  setStatus('Reset snoozed domains.', 'ok');
});

// --- F15: Command Palette (<dialog closedby="any">) -------------------------
function buildCommands() {
  return [
    { label: 'Save current job to pipeline', kbd: 'S', run: () => clickIfEnabled(elements.save) },
    { label: 'Mark current job applied', kbd: 'A', run: () => clickIfEnabled(elements.applied) },
    { label: 'Autofill application form', kbd: 'F', run: () => clickIfEnabled(elements.fill) },
    {
      label: 'Dry-run autofill diff preview',
      kbd: 'Preview',
      run: () => clickIfEnabled(elements.previewFillBtn),
    },
    {
      label: 'Undo last autofill on page',
      kbd: 'Undo',
      run: () => clickIfEnabled(elements.undoFillBtn),
    },
    {
      label: 'Toggle in-page JD skill highlighter',
      kbd: 'Lens',
      run: () => clickIfEnabled(elements.highlightJdBtn),
    },
    {
      label: 'Run server ATS fit & keyword gap score',
      kbd: 'ATS',
      run: () => {
        activateTab('apply');
        elements.runAtsScoreBtn?.click();
      },
    },
    {
      label: 'Generate tailored cover letter',
      kbd: 'Letter',
      run: () => {
        activateTab('apply');
        elements.generateCoverLetterBtn?.click();
      },
    },
    {
      label: 'Draft screening question answer',
      kbd: 'Copilot',
      run: () => {
        activateTab('apply');
        elements.answerQuestionInput?.focus();
      },
    },
    {
      label: 'View pay benchmark and company',
      kbd: 'Intel',
      run: () => openSection('job', 'payPanel'),
    },
    {
      label: 'Open interview prep plan',
      kbd: 'Prep',
      run: () => openSection('job', 'learnPrepCard'),
    },
    {
      label: 'Archive this job description offline',
      kbd: 'MD',
      run: () => clickIfEnabled(elements.saveSnapshotBtn),
    },
    {
      label: 'Scan this job board for new roles',
      kbd: 'Feed',
      run: () => {
        openSection('track', 'feedScannerCard');
        elements.scanFeedBtn?.click();
      },
    },
    {
      label: 'Add a quick-copy snippet',
      kbd: 'Snip',
      run: () => {
        openSection('apply', 'snippetsPanel');
        elements.snippetLabelInput?.focus();
      },
    },
    { label: 'This week: goal, streak, follow-ups', kbd: 'Week', run: () => activateTab('track') },
    { label: 'Go to Role', kbd: '1', run: () => activateTab('job') },
    { label: 'Go to Apply', kbd: '2', run: () => activateTab('apply') },
    { label: 'Go to Track', kbd: '3', run: () => activateTab('track') },
    { label: 'Go to Settings', kbd: '4', run: () => activateTab('settings') },
    { label: 'Switch theme (Auto / Dark / Light)', kbd: 'Theme', run: () => cycleTheme() },
    { label: 'Copy clean job link', kbd: 'L', run: () => clickIfEnabled(elements.copyLinkBtn) },
    { label: 'Open notes for this role', kbd: 'N', run: () => openSection('track', 'notesPanel') },
    { label: 'Copy weekly recap', kbd: 'Recap', run: () => elements.copyRecapBtn?.click() },
    {
      label: 'Export job-search log (CSV)',
      kbd: 'Log',
      run: () => elements.exportActivityBtn?.click(),
    },
    {
      label: 'Change accent color',
      kbd: 'Color',
      run: () => openSection('settings', 'appearancePanel'),
    },
    { label: 'Open Linear Job web workspace', kbd: 'O', run: () => openApp(appPathForJob()) },
  ];
}

function renderCommandPalette() {
  if (!elements.commandPaletteList) return;
  const q = cleanText(elements.commandPaletteInput?.value || '', 80).toLowerCase();
  const base = buildCommands();
  for (const snippet of snippets) {
    base.push({
      label: `Copy snippet: ${snippet.label}`,
      kbd: 'Copy',
      run: () => copySnippet(snippet),
    });
  }
  for (const r of state.recentJobs) {
    base.push({
      label: `Revisit: ${r.title} at ${r.company}`,
      kbd: statusLabel(r.status, false),
      run: () => extensionApi.tabs.create({ url: sanitizeJobUrl(r.url) }),
    });
  }
  filteredCommands = base.filter((c) => !q || c.label.toLowerCase().includes(q));
  commandActiveIndex = Math.min(commandActiveIndex, Math.max(0, filteredCommands.length - 1));
  elements.commandPaletteList.replaceChildren();
  filteredCommands.forEach((cmd, idx) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cmd-item';
    btn.setAttribute('data-active', String(idx === commandActiveIndex));
    const span = document.createElement('span');
    span.textContent = cmd.label;
    const kbd = document.createElement('span');
    kbd.className = 'cmd-kbd';
    kbd.textContent = cmd.kbd;
    btn.append(span, kbd);
    btn.addEventListener('click', () => {
      closeModal(elements.commandPalette);
      cmd.run();
    });
    li.append(btn);
    elements.commandPaletteList.append(li);
  });
}

function openCommandPaletteModal() {
  commandActiveIndex = 0;
  if (elements.commandPaletteInput) elements.commandPaletteInput.value = '';
  renderCommandPalette();
  openModal(elements.commandPalette);
  elements.commandPaletteInput?.focus();
}

elements.openCommandPalette?.addEventListener('click', () => openCommandPaletteModal());
elements.closeCommandPaletteBtn?.addEventListener('click', () =>
  closeModal(elements.commandPalette),
);
elements.commandPaletteInput?.addEventListener('input', () => {
  commandActiveIndex = 0;
  renderCommandPalette();
});
elements.commandPaletteInput?.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    commandActiveIndex = Math.min(filteredCommands.length - 1, commandActiveIndex + 1);
    renderCommandPalette();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    commandActiveIndex = Math.max(0, commandActiveIndex - 1);
    renderCommandPalette();
  } else if (event.key === 'Enter' && filteredCommands[commandActiveIndex]) {
    event.preventDefault();
    const picked = filteredCommands[commandActiveIndex];
    closeModal(elements.commandPalette);
    picked.run();
  }
});

// --- Standard Core Action Handlers ------------------------------------------
// Offers Undo for a stage change when the role was already tracked; the
// server keeps applications, so an untracked role cannot be un-saved.
function undoStageAction(previous, next, activityAt = '') {
  const job = state.job;
  if (!job || !isTrackedStatus(previous) || previous === next) return null;
  return {
    label: 'Undo',
    run: () =>
      withBusy(`Restoring ${statusLabel(previous, false)}…`, async () => {
        const result = await send('setStatus', {
          job,
          status: previous,
          notes: elements.candidateNotes.value.trim(),
          tags: currentTags,
          undoOf: next,
          undoAt: activityAt,
        });
        if (state.job === job) {
          render({ ...result, job, settings: state.settings, status: { status: previous } });
        }
        renderToday().catch(() => {});
        return { message: `Back to ${statusLabel(previous, false)}.`, kind: 'ok' };
      }),
  };
}

elements.importAiApply?.addEventListener('click', () =>
  withBusy('Importing & queuing AI Apply…', async () => {
    await requestOrigins([state.settings.apiBase]);
    const resumeSel = selectedResumeSelection();
    const notes = elements.candidateNotes?.value?.trim() || '';
    const result = await send('importAndAiApply', {
      job: state.job,
      notes: notes || undefined,
      tags: currentTags.length ? currentTags : undefined,
      ...resumeSel,
    });
    if (notes || currentTags.length) {
      const key = state.job.canonicalUrl || state.job.url;
      await send('saveNotesTags', { key, notes, tags: currentTags }).catch(() => {});
    }
    render({ ...result, job: state.job, settings: state.settings });
    await recordRecentJob(state.job);
    refreshAiApplyState({ refresh: true }).catch(() => {});
    if (result.skipped) {
      return {
        message: `Saved to pipeline. AI Apply skipped: ${cleanText(result.skipped.reason || 'check AI Apply', 90)}.`,
        kind: 'warn',
      };
    }
    return {
      message: result.runnerStarted
        ? 'Imported to pipeline & AI Apply started!'
        : result.runnerEnabled
          ? 'Imported & queued for AI Apply.'
          : 'Imported & queued! Turn on AI Apply runner in the Apply tab to start.',
      kind: 'ok',
    };
  }),
);

elements.save.addEventListener('click', () =>
  withBusy('Saving this job…', async () => {
    const previous = state.currentStatus;
    await requestOrigins([state.settings.apiBase]);
    const refreshing = isTrackedStatus(previous);
    const result = await send('save', {
      job: state.job,
      refreshOnly: refreshing,
      ...selectedResumeSelection(),
    });
    if (!refreshing && (elements.candidateNotes?.value?.trim() || currentTags.length)) {
      const key = state.job.canonicalUrl || state.job.url;
      await send('saveNotesTags', {
        key,
        notes: elements.candidateNotes.value.trim(),
        tags: currentTags,
      }).catch(() => {});
    }
    render({ ...result, job: state.job, settings: state.settings });
    await recordRecentJob(state.job);
    return {
      message: result.queued
        ? 'Saved locally. It will sync automatically.'
        : refreshing
          ? 'Job details updated; application stage preserved.'
          : 'Saved to your pipeline.',
      kind: result.queued ? 'warn' : 'ok',
      action: refreshing ? undefined : undoStageAction(previous, 'saved', result.activityAt),
    };
  }),
);

elements.applied.addEventListener('click', () =>
  withBusy('Recording this application…', async () => {
    const previous = state.currentStatus;
    await requestOrigins([state.settings.apiBase]);
    const result = await send('markApplied', { job: state.job, ...selectedResumeSelection() });
    if (elements.candidateNotes?.value?.trim() || currentTags.length) {
      const key = state.job.canonicalUrl || state.job.url;
      await send('saveNotesTags', {
        key,
        notes: elements.candidateNotes.value.trim(),
        tags: currentTags,
      }).catch(() => {});
    }
    render({ ...result, job: state.job, settings: state.settings });
    await recordRecentJob(state.job);
    renderToday().catch(() => {});
    return {
      message: result.queued
        ? 'Marked applied locally. It will sync automatically.'
        : 'Application recorded.',
      kind: result.queued ? 'warn' : 'ok',
      action: undoStageAction(previous, 'applied', result.activityAt),
    };
  }),
);

elements.statusSelect.addEventListener('change', () => {
  const newStatus = elements.statusSelect.value;
  if (!state.job || newStatus === state.currentStatus) return;
  if (newStatus === 'untracked') {
    // The server keeps applications; "Untracked" only labels a role never saved.
    elements.statusSelect.value = state.currentStatus || 'untracked';
    return;
  }
  const previous = state.currentStatus;
  withBusy(`Updating status to ${newStatus}…`, async () => {
    await requestOrigins([state.settings.apiBase]);
    const result = await send('setStatus', {
      job: state.job,
      status: newStatus,
      notes: elements.candidateNotes.value.trim(),
      tags: currentTags,
    });
    render({ ...result, job: state.job, settings: state.settings, status: { status: newStatus } });
    await recordRecentJob(state.job);
    renderToday().catch(() => {});
    if (newStatus === 'offer') celebrate();
    return {
      message:
        newStatus === 'offer'
          ? 'Offer recorded. Congratulations!'
          : `Status updated to ${statusLabel(newStatus, false)}.`,
      kind: 'ok',
      action: undoStageAction(previous, newStatus, result.activityAt),
    };
  });
});

elements.fill.addEventListener('click', () =>
  withBusy('Loading your applicant vault…', async () => {
    await requestOrigins([state.settings.apiBase, ...(state.job?.embeddedAtsOrigins || [])]);
    const result = await send('fill');
    return {
      message:
        result.count > 0
          ? `Filled ${result.count} field${result.count === 1 ? '' : 's'}. Review everything before submitting.`
          : 'No safe matching fields were found.',
      kind: result.count > 0 ? 'ok' : '',
    };
  }),
);

elements.refreshTrackedJobs?.addEventListener('click', () =>
  withBusy('Updating refresh preference…', async () => {
    const result = await send('setSettings', {
      settings: { refreshTrackedJobs: !state.settings.refreshTrackedJobs },
    });
    state.settings = result.settings;
    syncControls();
    return {
      message: state.settings.refreshTrackedJobs
        ? 'Saved-job refresh enabled for supported employer ATS pages.'
        : 'Saved-job refresh disabled.',
      kind: 'ok',
    };
  }),
);

elements.tracking.addEventListener('click', () =>
  withBusy(
    state.tracking ? 'Disabling submit detection…' : 'Enabling submit detection for this site…',
    async () => {
      if (state.tracking && state.canDisableTracking) {
        await send('disableTracking');
        state.tracking = false;
        return { message: 'Submit detection disabled for this site.', kind: 'ok' };
      }
      await ensureTracking();
      state.tracking = true;
      return {
        message: 'Detection enabled for this site. The extension never submits forms.',
        kind: 'ok',
      };
    },
  ),
);

elements.openApp.addEventListener('click', async () => {
  try {
    await openApp();
  } catch (error) {
    setStatus(error?.message || String(error), 'err');
  }
});

elements.editJob.addEventListener('click', () => setEditorOpen(!state.editorOpen));
elements.cancelEdit.addEventListener('click', () => {
  setEditorOpen(false);
  elements.editJob.focus();
});

elements.applyEdits.addEventListener('click', () => {
  if (!state.job || !state.editorOpen) return;
  const title = cleanText(elements.editTitle.value, 160);
  const company = cleanText(elements.editCompany.value, 160);
  const location = cleanText(elements.editLocation.value, 160);
  if (!title || !company) {
    setStatus('Add both a job title and company before using corrections.', 'err');
    (!title ? elements.editTitle : elements.editCompany).focus();
    return;
  }
  state.job = { ...state.job, title, company, location };
  setEditorOpen(false);
  render({ job: state.job, status: { status: state.currentStatus, queued: state.queued } });
  setStatus('Corrections ready. Your next save or applied action will use them.', 'ok');
  recordRecentJob(state.job).catch(() => {});
  elements.editJob.focus();
});

elements.copySummary.addEventListener('click', () =>
  withBusy('Preparing a safe summary…', async () => {
    const summary = sanitizedJobSummary(state.job);
    if (!summary) throw new Error('No job details are available to copy.');
    await writeClipboard(summary);
    return { message: 'Sanitized job summary copied.', kind: 'ok' };
  }),
);

elements.openPitch.addEventListener('click', () => togglePitchDrawer());

elements.copyInMailPitch.addEventListener('click', async () => {
  const text = elements.pitchInMail.textContent;
  if (text) {
    await writeClipboard(text);
    setStatus('InMail pitch copied to clipboard.', 'ok');
  }
});

elements.copyElevatorPitch.addEventListener('click', async () => {
  const text = elements.pitchElevator.textContent;
  if (text) {
    await writeClipboard(text);
    setStatus('Elevator pitch copied to clipboard.', 'ok');
  }
});

elements.copySalaryPitch.addEventListener('click', async () => {
  const text = elements.pitchSalary.textContent;
  if (text) {
    await writeClipboard(text);
    setStatus('Salary note copied to clipboard.', 'ok');
  }
});

elements.copyMissingSkills.addEventListener('click', async () => {
  const skills = Array.from(elements.missingSkills.children)
    .map((c) => c.textContent)
    .join(', ');
  if (skills) {
    await writeClipboard(skills);
    setStatus('Missing skills copied to clipboard.', 'ok');
  }
});

elements.candidateNotes.addEventListener('input', () => queueSaveNotesTags());

elements.addTagBtn.addEventListener('click', () => {
  const val = cleanText(elements.newTagInput.value, 30).replace(/^#/, '');
  if (val && !currentTags.includes(val)) {
    currentTags.push(val);
    renderTags();
    queueSaveNotesTags();
  }
  elements.newTagInput.value = '';
});

elements.newTagInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    elements.addTagBtn.click();
  }
});

elements.quickTags.addEventListener('click', (event) => {
  const target = event.target.closest?.('[data-tag]');
  if (!target) return;
  const tag = target.dataset.tag;
  if (tag && !currentTags.includes(tag)) {
    currentTags.push(tag);
    renderTags();
    queueSaveNotesTags();
  }
});

async function setReminder(days) {
  if (!state.job) return;
  const targetDate = new Date(Date.now() + days * 86_400_000).toISOString();
  await withBusy(`Setting reminder for +${days} days…`, async () => {
    await send('setFollowUpReminder', { job: state.job, targetDate });
    elements.activeReminder.hidden = false;
    const formatted = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
      new Date(targetDate),
    );
    elements.reminderDateText.textContent = formatted;
    renderToday().catch(() => {});
    return { message: `Reminder set for ${formatted}.`, kind: 'ok' };
  });
}

elements.remind1d?.addEventListener('click', () => setReminder(1));
elements.remind3d.addEventListener('click', () => setReminder(3));
elements.remind7d.addEventListener('click', () => setReminder(7));
elements.remind14d.addEventListener('click', () => setReminder(14));

elements.cancelReminder.addEventListener('click', () =>
  withBusy('Clearing reminder…', async () => {
    if (!state.job) return;
    await send('clearFollowUpReminder', { job: state.job });
    elements.activeReminder.hidden = true;
    renderToday().catch(() => {});
    return { message: 'Follow-up reminder cleared.', kind: 'ok' };
  }),
);

elements.exportCalendar.addEventListener('click', () => {
  if (!state.job) return;
  const ics = generateIcsCalendar(state.job, elements.candidateNotes.value.trim());
  const filename =
    `${cleanText(state.job.company, 40) || 'job'}-${cleanText(state.job.title, 40) || 'role'}.ics`
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '-');
  downloadFile(filename, ics, 'text/calendar');
  setStatus('Calendar event (.ics) exported.', 'ok');
});

elements.exportCsv.addEventListener('click', () =>
  withBusy('Exporting application pipeline to CSV…', async () => {
    const res = await send('exportApplicationData', { format: 'csv' });
    downloadFile(res.filename || 'linear-job-applications.csv', res.csv || '', 'text/csv');
    return { message: `Exported ${res.count || 0} applications to CSV.`, kind: 'ok' };
  }),
);

elements.exportJson.addEventListener('click', () =>
  withBusy('Exporting application pipeline to JSON…', async () => {
    const res = await send('exportApplicationData', { format: 'json' });
    downloadFile(
      res.filename || 'linear-job-applications.json',
      res.json || '',
      'application/json',
    );
    return { message: `Exported ${res.count || 0} applications to JSON.`, kind: 'ok' };
  }),
);

elements.recentSearch.addEventListener('input', () => {
  recentSearchTerm = elements.recentSearch.value.trim();
  renderRecentJobs();
});

const filterButtons = [
  { id: 'filterAll', val: 'all' },
  { id: 'filterSaved', val: 'saved' },
  { id: 'filterApplied', val: 'applied' },
  { id: 'filterInterview', val: 'interviewing' },
  { id: 'filterOffer', val: 'offer' },
];

filterButtons.forEach(({ id, val }) => {
  elements[id]?.addEventListener('click', () => {
    recentStatusFilter = val;
    filterButtons.forEach((b) => elements[b.id]?.classList.remove('active'));
    elements[id]?.classList.add('active');
    renderRecentJobs();
  });
});

elements.customRulesPanel.addEventListener('toggle', () => {
  if (elements.customRulesPanel.open) loadCustomRules();
});

elements.addCustomRuleBtn.addEventListener('click', async () => {
  const selector = elements.customRuleSelector.value.trim();
  const role = elements.customRuleRole.value;
  if (!selector) {
    setStatus('Enter a CSS selector for the custom rule.', 'err');
    return;
  }
  await send('saveCustomFieldRule', { rule: { selector, role } });
  elements.customRuleSelector.value = '';
  await loadCustomRules();
  setStatus('Custom rule added.', 'ok');
});

elements.outboxInspectorPanel.addEventListener('toggle', () => {
  if (elements.outboxInspectorPanel.open) loadOutboxDetails();
});

elements.themeToggle.addEventListener('click', () => cycleTheme());

let popupWindowId = null;
if (extensionApi.windows?.getCurrent) {
  extensionApi.windows.getCurrent().then(
    (current) => {
      popupWindowId = current?.id ?? null;
    },
    () => {},
  );
}

elements.dockSidePanel.addEventListener('click', async () => {
  try {
    // Keep Chrome's user activation: do not await messaging or tab lookup before opening.
    if (popupWindowId !== null && extensionApi.sidePanel?.open) {
      await extensionApi.sidePanel.open({ windowId: popupWindowId });
    } else {
      await send('openSidePanel');
    }
    if (typeof window !== 'undefined') window.close?.();
  } catch (error) {
    setStatus(error?.message || 'Side panel unavailable.', 'err');
  }
});

elements.rescan.addEventListener('click', () =>
  withBusy('Rescanning this page…', async () => {
    let result;
    try {
      result = await send('inspect');
    } catch (error) {
      // The side panel has no activeTab grant on a newly visited site, so
      // Chrome refuses the script; ask for that site inside this click.
      const [tab] = await extensionApi.tabs
        .query({ active: true, currentWindow: true })
        .catch(() => []);
      if (!/^https?:\/\//i.test(tab?.url || '')) throw error;
      result = { job: null, tabUrl: tab.url };
    }
    // Chrome MV3 Side Panel best practice: clicking inside a docked Side Panel does not
    // implicitly grant activeTab on a newly visited custom domain. If inspection lacked
    // host access on an http(s) tab, request origin access inside this click gesture.
    if (!result.job && /^https?:\/\//i.test(result.tabUrl || '')) {
      const granted = await requestOrigins([result.tabUrl]).catch(() => false);
      if (granted) {
        result = await send('inspect');
      }
    }
    setEditorOpen(false);
    render(result);
    await recordRecentJob(result.job);
    return {
      message: result.job
        ? 'Job details refreshed from the page.'
        : 'No job details were detected.',
      kind: result.job ? 'ok' : 'warn',
    };
  }),
);

elements.nextAction.addEventListener('click', () => {
  if (state.nextAction === 'settings') {
    activateTab('settings');
    elements.settingsPanel.open = true;
    elements.connectionToken.focus();
  } else if (state.nextAction === 'save') clickIfEnabled(elements.save);
  else if (state.nextAction === 'applied') clickIfEnabled(elements.applied);
  else if (state.nextAction === 'openApp') clickIfEnabled(elements.openApp);
  else clickIfEnabled(elements.rescan);
});

elements.recentJobs.addEventListener('click', async (event) => {
  const button = event.target.closest?.('button[data-recent-index]');
  if (!button) return;
  const recent = filterRecentJobs()[Number(button.dataset.recentIndex)];
  if (!recent) return;
  try {
    await extensionApi.tabs.create({ url: sanitizeJobUrl(recent.url) });
  } catch (error) {
    setStatus(error?.message || String(error), 'err');
  }
});

elements.clearRecent.addEventListener('click', () =>
  withBusy('Clearing recent jobs…', async () => {
    await storageRemove(RECENT_JOBS_KEY);
    state.recentJobs = [];
    renderRecentJobs();
    return { message: 'Recent jobs cleared from this browser.', kind: 'ok' };
  }),
);

elements.connect.addEventListener('click', () =>
  withBusy('Testing your connection…', async () => {
    const apiBase = serviceBase(elements.apiBase.value.trim());
    const appBase = serviceBase(elements.appBase.value.trim());
    const connectionToken = elements.connectionToken.value.trim();
    await requestOrigins([apiBase]);
    const settings = { apiBase, appBase, connectionToken };
    const saved = await send('setSettings', { settings });
    state.settings = saved.settings;
    state.bootstrap = null;
    state.activeResumeId = '';
    state.matchScore = null;
    state.matchVerdict = '';
    elements.connectionToken.value = '';
    elements.connectionToken.placeholder = 'Connected — paste a new token to replace it';
    updateConnectionIndicator();
    updateNextAction();
    await loadRecentJobs();
    loadSnapshots().catch(() => {});
    loadOutboxDetails().catch(() => {});
    refreshAiApply(true);
    send('getCompanionBootstrap', { refresh: true })
      .then((boot) => {
        state.bootstrap = boot;
        state.activeResumeId = boot.activeResumeId || '';
        if (state.job) renderInsights(state.job);
      })
      .catch(() => {});
    send('inspect')
      .then(render)
      .catch(() => {});
    return { message: 'Connected to Linear Job.', kind: 'ok' };
  }),
);

elements.clearToken.addEventListener('click', () =>
  withBusy('Disconnecting…', async () => {
    const saved = await send('setSettings', { settings: { clearToken: true } });
    state.settings = saved.settings;
    state.bootstrap = null;
    state.activeResumeId = '';
    if (state.job) renderInsights(state.job);
    elements.connectionToken.value = '';
    elements.connectionToken.placeholder = 'Paste a token generated by Linear Job';
    updateConnectionIndicator();
    updateNextAction();
    return { message: 'Connection token removed from this browser.', kind: 'ok' };
  }),
);

elements.retry.addEventListener('click', () =>
  withBusy('Retrying queued updates…', async () => {
    await requestOrigins([state.settings.apiBase]);
    const result = await send('flushOutbox');
    state.outboxCount = Math.max(0, Number(result.remaining) || 0);
    let rejected = 0;
    if (Math.max(0, Number(result.deadLettered) || 0) > 0) {
      const recovery = await send('retryDeadLetters');
      rejected = recovery.sync
        ? Math.max(0, Number(recovery.sync.deadLettered) || 0)
        : Math.max(0, Number(recovery.remainingDeadLetters) || 0);
      state.outboxCount = recovery.sync
        ? Math.max(0, Number(recovery.sync.remaining) || 0)
        : Math.max(0, Number(recovery.queueCount) || 0) + rejected;
    }
    elements.outbox.hidden = state.outboxCount === 0;
    elements.outbox.textContent = state.outboxCount ? String(state.outboxCount) : '';
    if (rejected) {
      return {
        message: `${rejected} update${rejected === 1 ? '' : 's'} rejected by Linear Job still need${rejected === 1 ? 's' : ''} attention.`,
        kind: 'warn',
      };
    }
    return {
      message: state.outboxCount
        ? 'Some updates are still waiting for a connection.'
        : 'Queued updates are synced.',
      kind: state.outboxCount ? 'warn' : 'ok',
    };
  }),
);

elements.helpToggle.addEventListener('click', () => toggleShortcutHelp());
elements.shortcutHelp.addEventListener('toggle', () => {
  elements.helpToggle.setAttribute('aria-expanded', String(elements.shortcutHelp.open));
  elements.helpToggle.setAttribute(
    'aria-label',
    elements.shortcutHelp.open ? 'Hide keyboard shortcuts' : 'Show keyboard shortcuts',
  );
});

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing) return;
  if ((event.metaKey || event.ctrlKey) && String(event.key || '').toLowerCase() === 'k') {
    event.preventDefault();
    openCommandPaletteModal();
    return;
  }
  // Alt+1…9 copies a snippet; event.code survives layouts where Alt changes the key.
  const digit = /^Digit([1-9])$/.exec(String(event.code || ''));
  // Option+digit types characters (• [ ] | { }) on Mac and German layouts.
  const typing = isTypingTarget(event.target) || isTypingTarget(document.activeElement);
  if (event.altKey && !event.ctrlKey && !event.metaKey && digit && !typing) {
    const snippet = snippets[Number(digit[1]) - 1];
    if (snippet) {
      event.preventDefault();
      copySnippet(snippet).catch(() => {});
    }
    return;
  }
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    isTypingTarget(event.target) ||
    isTypingTarget(document.activeElement) ||
    document.querySelector?.('dialog[open]')
  ) {
    return;
  }
  const key = String(event.key || '').toLowerCase();
  if (key === '/') {
    event.preventDefault();
    openCommandPaletteModal();
    return;
  }
  if (['1', '2', '3', '4'].includes(key)) {
    event.preventDefault();
    activateTab(TAB_KEYS[Number(key) - 1], { focusTab: true });
    return;
  }
  const shortcuts = {
    s: elements.save,
    a: elements.applied,
    f: elements.fill,
    e: elements.editJob,
    c: elements.copySummary,
    l: elements.copyLinkBtn,
    p: elements.openPitch,
    r: elements.rescan,
  };
  if (key === 'n') {
    event.preventDefault();
    openSection('track', 'notesPanel');
    elements.candidateNotes?.focus();
    return;
  }
  if (key === 'o') {
    event.preventDefault();
    openApp(appPathForJob()).catch(() => {});
    return;
  }
  if (key === '?') {
    event.preventDefault();
    toggleShortcutHelp();
    return;
  }
  const target = shortcuts[key];
  if (!target) return;
  event.preventDefault();
  clickIfEnabled(target);
});

// --- F20: AI Apply Runner + Live Telemetry Timeline -------------------------
const AI_APPLY_OUTCOMES = {
  submitted: 'submitted',
  needs_user: 'needs you',
  failed: 'failed',
  canceled: 'canceled',
};

// Words for the server's pacing hold codes (backend ai_apply_pacing.go).
function aiApplyPacingCopy(hold) {
  switch (hold) {
    case 'personal_daily':
      return 'Reached your daily limit.';
    case 'daily':
      return "Reached today's limit for this mode.";
    case 'hourly':
      return "Reached this hour's limit.";
    case 'mode_paused':
      return 'This mode is paused.';
    case 'site_daily':
      return 'Spacing out applications to the same employer.';
    case 'site_cooldown':
      return 'The employer site asked for a break.';
    case 'site_busy':
    case 'provider_busy':
    case 'site_pacing':
      return 'Waiting for the employer site to be free.';
    default:
      return 'Pacing applications so employers do not see a burst.';
  }
}

function aiApplyStateLabel(ai) {
  if (!ai || ai.connected === false) {
    return { text: ai ? 'Connect the extension to use AI Apply.' : 'Off', tone: ai ? 'warn' : '' };
  }
  if (ai.status?.entitled === false || ai.pauseReason === 'pro') {
    return { text: 'AI Apply requires LinearBits Pro.', tone: 'warn' };
  }
  if (!ai.enabled) return { text: 'Off', tone: '' };
  if (!ai.permission)
    return { text: 'Needs access to HTTPS sites. Turn it off and on again.', tone: 'warn' };
  if (ai.pausedUntil) {
    const until = new Date(ai.pausedUntil);
    const time = Number.isNaN(until.getTime())
      ? 'later'
      : until.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (ai.pauseReason === 'pacing') {
      return {
        text: `${aiApplyPacingCopy(ai.pauseHold)} Next try at ${time}.`,
        tone: '',
      };
    }
    return { text: `Out of application credits. Checking again at ${time}.`, tone: 'warn' };
  }
  if (ai.status && ai.status.enabled === false)
    return { text: 'Paused in Linear Job.', tone: 'warn' };
  if (ai.active) return { text: 'Applying now', tone: 'on' };
  return { text: 'On. Waiting for queued jobs.', tone: 'on' };
}

function renderAiApply(ai) {
  if (!elements.aiApplyToggle) return;
  state.aiApply = ai && typeof ai === 'object' ? ai : null;
  const current = state.aiApply;
  const proLocked = current?.status?.entitled === false || current?.pauseReason === 'pro';
  const on = Boolean(current?.enabled) && !proLocked;
  const label = aiApplyStateLabel(current);
  elements.aiApplyState.textContent = label.text;
  elements.aiApplyState.className = `ai-apply-state${label.tone ? ` ${label.tone}` : ''}`;
  elements.aiApplyToggle.setAttribute('aria-checked', String(on));
  elements.aiApplyToggle.textContent = proLocked ? 'Upgrade to Pro' : on ? 'Turn off' : 'Turn on';
  elements.aiApplyToggle.disabled =
    aiApplyBusy || (!proLocked && !on && current?.connected === false);
  if (elements.aiApplyRunNowBtn) {
    elements.aiApplyRunNowBtn.disabled =
      aiApplyBusy ||
      proLocked ||
      !on ||
      current?.connected !== true ||
      current?.status?.enabled === false ||
      Boolean(current?.active);
  }
  const active = current?.active;
  elements.aiApplyRun.hidden = !active;
  elements.aiApplyRun.textContent = active
    ? `${cleanText(active.title, 120)} at ${cleanText(active.company, 120)}: ${cleanText(active.step, 160) || 'Working…'}`
    : '';
  const parts = [];
  const status = current?.status;
  if (status) {
    const queued = Math.max(0, Number(status.queued) || 0);
    const needsUser = Math.max(0, Number(status.needsUser) || 0);
    parts.push(`${queued} queued`);
    if (needsUser) parts.push(`${needsUser} need${needsUser === 1 ? 's' : ''} you`);
    parts.push(status.mode === 'auto' ? 'Auto mode' : 'Manual mode');
  }
  if (!active && current?.last?.title) {
    const outcome = AI_APPLY_OUTCOMES[current.last.outcome] || cleanText(current.last.outcome, 24);
    parts.push(`Last: ${cleanText(current.last.title, 80)} (${outcome})`);
  }
  elements.aiApplyQueue.textContent = parts.join(' · ');
  if (elements.aiApplyChip) {
    elements.aiApplyChip.hidden = !on;
    elements.aiApplyChip.dataset.active = String(Boolean(active));
    elements.aiApplyChip.textContent = 'AI';
    elements.aiApplyChip.title = active ? 'AI Apply is applying now' : 'AI Apply is on';
  }
  const needsYou = Math.max(0, Number(status?.needsUser) || 0);
  if (elements.applyTabBadge) {
    elements.applyTabBadge.hidden = needsYou === 0;
    elements.applyTabBadge.textContent = String(needsYou);
    elements.applyTabBadge.title = `${needsYou} AI Apply run${needsYou === 1 ? '' : 's'} need you`;
  }

  if (elements.aiApplyTimeline) {
    elements.aiApplyTimeline.replaceChildren();
    const events = Array.isArray(current?.recentEvents)
      ? current.recentEvents.slice(-5).reverse()
      : [];
    for (const ev of events) {
      const li = document.createElement('li');
      li.className = 'list-row';
      const span = document.createElement('span');
      span.textContent = `${cleanText(ev.step, 24)} · ${cleanText(ev.detail || ev.title, 90)}`;
      li.append(span);
      elements.aiApplyTimeline.append(li);
    }
  }
}

async function refreshAiApply(refresh = false) {
  try {
    renderAiApply(await send('aiApply:getState', { refresh }));
  } catch {
    renderAiApply(state.aiApply);
  }
}

elements.aiApplyToggle?.addEventListener('click', async () => {
  if (aiApplyBusy) return;
  if (state.aiApply?.status?.entitled === false || state.aiApply?.pauseReason === 'pro') {
    const appBase = serviceBase(state.settings.appBase).replace(/\/jobs\/?$/, '');
    await extensionApi.tabs.create({ url: `${appBase}/pricing` });
    return;
  }
  const turningOn = !state.aiApply?.enabled;
  aiApplyBusy = true;
  elements.aiApplyToggle.disabled = true;
  try {
    if (turningOn && !state.aiApply?.permission && !aiApplySetupPage) {
      await extensionApi.tabs.create({
        url: extensionApi.runtime.getURL('popup.html?setup=ai-apply'),
      });
      setStatus('Finish enabling AI Apply in the setup tab.', 'ok');
      return;
    }
    if (turningOn) {
      const granted = await extensionApi.permissions.request({ origins: [AI_APPLY_ORIGIN] });
      if (!granted)
        throw new Error('AI Apply needs access to HTTPS sites to open employer apply pages.');
    }
    const result = await send('aiApply:setEnabled', { enabled: turningOn });
    renderAiApply(result);
    setStatus(
      turningOn
        ? 'AI Apply is on. Queued jobs open in a background tab and are submitted for you.'
        : 'AI Apply is off.',
      'ok',
    );
  } catch (error) {
    setStatus(error?.message || String(error), 'err');
  } finally {
    aiApplyBusy = false;
    renderAiApply(state.aiApply);
  }
});

elements.aiApplyRunNowBtn?.addEventListener('click', async () => {
  if (
    aiApplyBusy ||
    !state.aiApply?.enabled ||
    state.aiApply?.connected !== true ||
    state.aiApply?.status?.enabled === false ||
    state.aiApply?.active
  )
    return;
  aiApplyBusy = true;
  renderAiApply(state.aiApply);
  try {
    const granted = await extensionApi.permissions.request({ origins: [AI_APPLY_ORIGIN] });
    if (!granted) {
      setStatus('AI Apply needs access to HTTPS sites to run queued jobs.', 'err');
      return;
    }
    const res = await send('aiApply:runNow');
    renderAiApply(res);
    setStatus('Triggered AI Apply runner tick.', 'ok');
  } catch (error) {
    setStatus(error?.message || String(error), 'err');
  } finally {
    aiApplyBusy = false;
    renderAiApply(state.aiApply);
  }
});

elements.aiApplyOpen?.addEventListener('click', async () => {
  try {
    const url = state.aiApply?.appUrl || `${serviceBase(state.settings.appBase)}/apply/ai`;
    await extensionApi.tabs.create({ url: serviceBase(url) });
  } catch (error) {
    setStatus(error?.message || String(error), 'err');
  }
});

// Auto-refresh active tab inspection when Side Panel stays open across tab switches.
let inspectSequence = 0;
let tabRefreshPending = false;

function refreshForActiveTab() {
  const sequence = (inspectSequence += 1);
  if (state.busy) {
    tabRefreshPending = true;
    return;
  }
  tabRefreshPending = false;
  render({ job: null, settings: state.settings, status: { status: 'untracked' } });
  elements.role.textContent = 'Scanning this tab…';
  send('inspect')
    .then((res) => {
      if (sequence !== inspectSequence) return;
      const nextKey = res?.job?.canonicalUrl || res?.job?.url || res?.job?.title || '';
      if (state.editorOpen && state.editorJobKey !== nextKey) setEditorOpen(false);
      render(res);
      if (state.activeTab === 'job' && intelSectionOpen()) loadIntelAndPrep().catch(() => {});
      else if (state.activeTab === 'track' && state.settings?.connected) {
        loadSyncedPipeline().catch(() => {});
      }
    })
    .catch((error) => {
      if (sequence !== inspectSequence) return;
      // Never leave the previous tab's job armed behind Save / Applied.
      setEditorOpen(false);
      render({ job: null, settings: state.settings, status: { status: 'untracked' } });
      elements.nextHint.textContent = friendlyInspectError(error);
    });
}

extensionApi.runtime?.onMessage?.addListener?.((message) => {
  if (message?.action === 'companion:tabUpdated') refreshForActiveTab();
});

// --- View preferences (per browser) -----------------------------------------
function readViewPrefs() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const parsed = JSON.parse(localStorage.getItem(VIEW_PREFS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readViewPref(key) {
  return readViewPrefs()[key];
}

function writeViewPref(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    const prefs = readViewPrefs();
    prefs[key] = value;
    localStorage.setItem(VIEW_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage can be unavailable; the popup still works without remembered layout.
  }
}

let intelLoadedFor = null;

function currentJobKey() {
  return state.job ? state.job.canonicalUrl || state.job.url || state.job.title || '' : '';
}

function intelSectionOpen() {
  return INTEL_SECTION_IDS.some((id) => Boolean(elements[id]?.open));
}

function restoreSectionState() {
  if (typeof document.querySelectorAll !== 'function') return;
  const saved = readViewPref('sections') || {};
  for (const section of document.querySelectorAll('details[data-sec]')) {
    const key = section.dataset.sec;
    if (typeof saved[key] === 'boolean') section.open = saved[key];
    section.addEventListener('toggle', () => {
      const sections = readViewPref('sections') || {};
      sections[key] = section.open;
      writeViewPref('sections', sections);
      if (
        section.open &&
        INTEL_SECTION_IDS.includes(section.id) &&
        intelLoadedFor !== currentJobKey()
      ) {
        loadIntelAndPrep().catch(() => {});
      }
    });
  }
}

function openSection(tab, sectionId) {
  activateTab(tab);
  const section = elements[sectionId] || document.getElementById(sectionId);
  if (!section) return;
  section.open = true;
  section.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
}

function showVersion() {
  const version = extensionApi?.runtime?.getManifest?.()?.version;
  if (elements.versionText && version)
    elements.versionText.textContent = `Job Companion ${version}`;
}

// --- Hero chips & fit ring ----------------------------------------------------
function compactMoney(value, currency) {
  const number = safeNumber(value);
  if (number === null) return '';
  const code = cleanText(currency, 3).toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      ...(code ? { style: 'currency', currency: code } : {}),
      notation: number >= 10000 ? 'compact' : 'standard',
      minimumFractionDigits: 0,
      maximumFractionDigits: number >= 1000 || Number.isInteger(number) ? 0 : 2,
    }).format(number);
  } catch {
    return `${code ? `${code} ` : ''}${Math.round(number).toLocaleString()}`;
  }
}

function compactSalary(job) {
  const salary = job?.insights?.salary || job?.salary;
  if (!salary || typeof salary !== 'object') return '';
  const currency = salary.currency || '';
  const unit = cleanText(salary.unit, 12).toLowerCase();
  const suffix = { year: '/yr', month: '/mo', week: '/wk', day: '/day', hour: '/hr' }[unit] || '';
  const min = compactMoney(salary.min, currency);
  const max = compactMoney(salary.max, currency);
  const single = compactMoney(salary.value, currency);
  const range = min && max && min !== max ? `${min}–${max}` : min || max || single;
  return range ? `${range}${suffix}` : '';
}

function renderHeroChips(job, insights, deadline) {
  if (!elements.heroChips) return;
  elements.heroChips.replaceChildren();
  if (!job) return;
  const chips = [];
  if (insights.workplaceType) chips.push({ text: cleanText(insights.workplaceType, 24) });
  const pay = compactSalary(job);
  if (pay) chips.push({ text: pay });
  if (insights.seniority) chips.push({ text: cleanText(insights.seniority, 24) });
  if (deadline && !(deadline.warning && deadline.days <= 3)) {
    chips.push(
      deadline.days <= 14
        ? { text: `${deadline.days}d left`, tone: 'warn', title: `Apply by ${deadline.dateLabel}` }
        : {
            text: `Due ${deadline.dateLabel.replace(/,\s*\d{4}$/, '')}`,
            title: deadline.dateLabel,
          },
    );
  }
  if (chips.length < 4 && insights.employmentTypes[0]) {
    chips.push({ text: cleanText(insights.employmentTypes[0], 20) });
  }
  for (const chip of chips.slice(0, 4)) {
    const el = document.createElement('span');
    el.className = `hchip${chip.tone ? ` ${chip.tone}` : ''}`;
    el.textContent = chip.text;
    if (chip.title) el.title = chip.title;
    elements.heroChips.append(el);
  }
  if (elements.paySummary) elements.paySummary.textContent = pay;
}

function fitScore() {
  if (Number.isFinite(state.matchScore)) {
    return {
      value: state.matchScore,
      label: state.atsScored ? (state.atsEstimate ? 'Est.' : 'ATS') : 'Fit',
    };
  }
  if (state.skillMatch?.total) {
    return {
      value: Math.round((state.skillMatch.matched / state.skillMatch.total) * 100),
      label: 'Skills',
    };
  }
  return null;
}

function renderRoleEmptyState() {
  const hasJob = Boolean(state.job);
  if (elements.roleEmpty) elements.roleEmpty.hidden = hasJob;
  for (const id of INTEL_SECTION_IDS) {
    if (elements[id]) elements[id].hidden = !hasJob;
  }
  if (!hasJob && elements.insightsPanel) elements.insightsPanel.hidden = true;
}

function renderFitRing() {
  if (!elements.fitRing) return;
  const fit = state.job ? fitScore() : null;
  elements.fitRing.hidden = !fit;
  if (!fit) return;
  const value = Math.max(0, Math.min(100, Math.round(fit.value)));
  elements.fitRingValue.textContent = String(value);
  elements.fitRingLabel.textContent = fit.label;
  elements.fitRingArc.setAttribute('stroke-dasharray', `${value} 100`);
  elements.fitRing.dataset.tone =
    value >= 75 ? 'good' : value >= 50 ? '' : value >= 35 ? 'warn' : 'bad';
  elements.fitRing.setAttribute(
    'aria-label',
    `${fit.label} score ${value} of 100. Open ATS scoring.`,
  );
}

elements.fitRing?.addEventListener('click', () => {
  openSection('apply', 'atsPanel');
  if (state.settings.connected) clickIfEnabled(elements.runAtsScoreBtn);
});

// --- Follow-up reminders (local) ---------------------------------------------
async function readReminders() {
  const stored = await storageGet(REMINDERS_KEY);
  const value = stored?.[REMINDERS_KEY];
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

async function loadActiveReminder(job) {
  const reminders = await readReminders();
  const url = job.canonicalUrl || job.url;
  const match = Object.values(reminders).find(
    (item) =>
      item &&
      ((job.fingerprint && item.fingerprint === job.fingerprint) ||
        (url && item.canonicalUrl === url)),
  );
  const when = match ? new Date(match.targetDate) : null;
  if (!when || Number.isNaN(when.getTime())) {
    elements.activeReminder.hidden = true;
    return;
  }
  elements.activeReminder.hidden = false;
  elements.reminderDateText.textContent = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(when);
}

// --- Quick-copy snippets (stored only in this browser) -----------------------
async function loadSnippets() {
  const stored = await storageGet(SNIPPETS_KEY);
  const list = Array.isArray(stored?.[SNIPPETS_KEY]) ? stored[SNIPPETS_KEY] : [];
  snippets = list
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      id: cleanText(item.id, 40) || `s${Math.random().toString(36).slice(2, 10)}`,
      label: cleanText(item.label, 40),
      value: String(item.value || '').slice(0, 600),
    }))
    .filter((item) => item.label && item.value)
    .slice(0, MAX_SNIPPETS);
  renderSnippets();
}

async function saveSnippets() {
  await storageSet({ [SNIPPETS_KEY]: snippets });
  renderSnippets();
}

async function copySnippet(snippet, button) {
  await writeClipboard(snippet.value);
  setStatus(`Copied “${snippet.label}”.`, 'ok');
  if (button?.dataset) {
    button.dataset.copied = 'true';
    if (typeof setTimeout === 'function') setTimeout(() => (button.dataset.copied = 'false'), 1400);
  }
}

function renderSnippets() {
  if (!elements.snippetsList) return;
  elements.snippetsList.replaceChildren();
  for (const snippet of snippets) {
    const li = document.createElement('li');
    li.className = 'snippet';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'snippet-copy';
    copy.title = 'Copy to clipboard';
    const label = document.createElement('strong');
    label.textContent = snippet.label;
    const value = document.createElement('span');
    value.textContent = snippet.value;
    const index = snippets.indexOf(snippet);
    if (index < 9) {
      const key = document.createElement('kbd');
      key.className = 'snippet-key';
      key.textContent = String(index + 1);
      key.title = `Alt+${index + 1}`;
      label.prepend?.(key);
    }
    copy.append(label, value);
    copy.addEventListener('click', () => copySnippet(snippet, copy).catch(() => {}));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn-icon-del';
    del.textContent = '×';
    del.setAttribute('aria-label', `Delete snippet ${snippet.label}`);
    del.addEventListener('click', () => {
      snippets = snippets.filter((item) => item.id !== snippet.id);
      saveSnippets().catch(() => {});
    });
    li.append(copy, del);
    elements.snippetsList.append(li);
  }
  if (elements.snippetsCount)
    elements.snippetsCount.textContent = snippets.length ? String(snippets.length) : '';
  if (elements.snippetsEmpty) elements.snippetsEmpty.hidden = snippets.length > 0;
  if (elements.snippetsKeyHint) elements.snippetsKeyHint.hidden = snippets.length === 0;
  const taken = new Set(snippets.map((item) => item.label.toLowerCase()));
  for (const chip of elements.snippetSuggestions?.children || []) {
    chip.hidden = taken.has(String(chip.dataset?.snippet || '').toLowerCase());
  }
}

async function addSnippet() {
  const label = cleanText(elements.snippetLabelInput.value, 40);
  const value = String(elements.snippetValueInput.value || '')
    .trim()
    .slice(0, 600);
  if (!label || !value) {
    setStatus('Add a name and the text to copy.', 'warn');
    (!label ? elements.snippetLabelInput : elements.snippetValueInput).focus();
    return;
  }
  if (snippets.length >= MAX_SNIPPETS) {
    setStatus(`Keep up to ${MAX_SNIPPETS} snippets. Delete one first.`, 'warn');
    return;
  }
  const existing = snippets.find((item) => item.label.toLowerCase() === label.toLowerCase());
  if (existing) existing.value = value;
  else snippets.push({ id: `s${Date.now().toString(36)}`, label, value });
  elements.snippetLabelInput.value = '';
  elements.snippetValueInput.value = '';
  await saveSnippets();
  setStatus(existing ? `Updated “${label}”.` : `Saved “${label}”.`, 'ok');
  elements.snippetLabelInput.focus();
}

elements.addSnippetBtn?.addEventListener('click', () => addSnippet().catch(() => {}));
elements.snippetValueInput?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    addSnippet().catch(() => {});
  }
});
elements.snippetLabelInput?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    elements.snippetValueInput.focus();
  }
});
elements.snippetSuggestions?.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-snippet]');
  if (!chip) return;
  elements.snippetLabelInput.value = chip.dataset.snippet;
  elements.snippetValueInput.focus();
});

// --- This week: goal, streak, follow-ups due ----------------------------------
async function loadWeeklyGoal() {
  const stored = await storageGet(WEEKLY_GOAL_KEY);
  const value = Math.round(Number(stored?.[WEEKLY_GOAL_KEY]));
  weeklyGoal = Number.isFinite(value) && value >= 1 && value <= 100 ? value : 10;
  if (elements.goalInput) elements.goalInput.value = String(weeklyGoal);
  if (elements.goalSummary) elements.goalSummary.textContent = `${weeklyGoal} / week`;
}

async function setWeeklyGoal(value) {
  const next = Math.max(1, Math.min(100, Math.round(Number(value)) || weeklyGoal));
  weeklyGoal = next;
  if (elements.goalInput) elements.goalInput.value = String(next);
  if (elements.goalSummary) elements.goalSummary.textContent = `${next} / week`;
  await storageSet({ [WEEKLY_GOAL_KEY]: next });
  await renderToday();
}

elements.goalMinus?.addEventListener('click', () => setWeeklyGoal(weeklyGoal - 1).catch(() => {}));
elements.goalPlus?.addEventListener('click', () => setWeeklyGoal(weeklyGoal + 1).catch(() => {}));
elements.goalInput?.addEventListener('change', () =>
  setWeeklyGoal(elements.goalInput.value).catch(() => {}),
);

async function renderToday(now = new Date()) {
  if (!elements.todayCard) return;
  const [storedActivity, reminders] = await Promise.all([
    storageGet(ACTIVITY_KEY),
    readReminders(),
  ]);
  const activity = Array.isArray(storedActivity?.[ACTIVITY_KEY])
    ? storedActivity[ACTIVITY_KEY]
    : [];
  const stats = weekStats(activity, now);
  const pct = Math.min(100, Math.round((stats.total / weeklyGoal) * 100));
  elements.goalRingArc.setAttribute('stroke-dasharray', `${pct} 100`);
  elements.goalRingValue.textContent = String(stats.total);
  elements.todayCard.dataset.met = String(stats.total >= weeklyGoal);
  elements.goalHeadline.textContent = `${stats.total} of ${weeklyGoal} applications this week`;
  elements.goalSubline.textContent = kit.goalHeadline(stats, weeklyGoal, now);
  if (stats.total >= weeklyGoal) maybeCelebrateGoal(stats).catch(() => {});
  elements.streakValue.textContent = String(stats.streak);
  elements.streakValue.parentElement?.setAttribute?.('data-hot', String(stats.streak >= 3));
  elements.weekBars.replaceChildren();
  const peak = Math.max(1, Math.ceil(weeklyGoal / 5), ...stats.days.map((day) => day.count));
  const names = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  stats.days.forEach((day, index) => {
    const bar = document.createElement('span');
    bar.className = 'week-bar';
    bar.dataset.count = String(day.count);
    bar.dataset.today = String(day.isToday);
    bar.title = `${day.count} applied`;
    const fill = document.createElement('i');
    fill.style.height = `${day.count ? Math.max(5, Math.round((day.count / peak) * 20)) : 3}px`;
    const label = document.createElement('b');
    label.textContent = names[index];
    bar.append(fill, label);
    elements.weekBars.append(bar);
  });

  const endOfToday = startOfDay(now).getTime() + 86_400_000;
  const due = Object.values(reminders)
    .filter((item) => item && Date.parse(item.targetDate) < endOfToday)
    .sort((a, b) => Date.parse(a.targetDate) - Date.parse(b.targetDate));
  elements.dueFollowUps.hidden = due.length === 0;
  elements.dueFollowUpsList.replaceChildren();
  for (const item of due.slice(0, 5)) {
    const li = document.createElement('li');
    li.className = 'list-row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'recent-open';
    const title = document.createElement('strong');
    title.textContent = cleanText(item.title, 72) || 'Application';
    const sub = document.createElement('span');
    sub.textContent = cleanText(item.company, 60);
    open.append(title, sub);
    const due = kit.dueLabel(item.targetDate, now);
    if (due.label) {
      const chip = document.createElement('span');
      chip.className = `due-chip${due.tone ? ` ${due.tone}` : ''}`;
      chip.textContent = due.label;
      li.append(chip);
    }
    const url = sanitizeJobUrl(item.canonicalUrl);
    if (url) open.addEventListener('click', () => extensionApi.tabs.create({ url }));
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'btn btn-xs';
    done.textContent = 'Done';
    done.addEventListener('click', async () => {
      await send('clearFollowUpReminder', {
        job: { fingerprint: item.fingerprint, canonicalUrl: item.canonicalUrl },
      }).catch(() => {});
      await renderToday();
      setStatus('Follow-up cleared.', 'ok');
    });
    li.prepend?.(open);
    if (!li.prepend) li.append(open);
    li.append(done);
    elements.dueFollowUpsList.append(li);
  }
  if (elements.trackTabBadge) {
    elements.trackTabBadge.hidden = due.length === 0;
    elements.trackTabBadge.textContent = String(due.length);
    elements.trackTabBadge.title = `${due.length} follow-up${due.length === 1 ? '' : 's'} due`;
  }
}

elements.outbox?.addEventListener('click', () => openSection('settings', 'outboxInspectorPanel'));
elements.aiApplyChip?.addEventListener('click', () => activateTab('apply'));

// --- 0.7.0 micro features ------------------------------------------------------
// Chrome's own wording for pages extensions can't read (chrome://, the Web
// Store, other extensions, blocked sites) means nothing to a job seeker.
function friendlyInspectError(error) {
  const message = String(error?.message || error || '');
  if (
    /cannot access|cannot be scripted|extensions gallery|chrome:\/\/|permission to access this host/i.test(
      message,
    )
  ) {
    return 'Chrome doesn’t let extensions read this page. Open a job posting in this tab.';
  }
  return message || 'Open a job posting to use the Companion.';
}

function learnOrigin() {
  try {
    return new URL(serviceBase(state.settings.appBase)).origin;
  } catch {
    return defaultWorkspaceOrigin;
  }
}

// Learn's public site config says which flag-gated pages exist for everyone.
const LEARN_FLAGS_TIMEOUT_MS = 1500;
let learnFlags = null;

async function loadLearnFlags() {
  const cached = await storageGet(LEARN_FLAGS_KEY).catch(() => ({}));
  const entry = cached?.[LEARN_FLAGS_KEY];
  if (entry?.flags && Date.now() - Number(entry.at || 0) < LEARN_FLAGS_TTL_MS) {
    learnFlags = entry.flags;
    return learnFlags;
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timeoutId = null;
  if (controller && typeof setTimeout === 'function') {
    timeoutId = setTimeout(() => controller.abort(), LEARN_FLAGS_TIMEOUT_MS);
  }
  try {
    const response = await fetch(`${serviceBase(state.settings.apiBase)}/api/config/site`, {
      credentials: 'omit',
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response.ok) return learnFlags;
    const body = await response.json();
    if (body?.featureFlags && typeof body.featureFlags === 'object') {
      learnFlags = body.featureFlags;
      await storageSet({ [LEARN_FLAGS_KEY]: { at: Date.now(), flags: learnFlags } }).catch(
        () => {},
      );
    }
    return learnFlags;
  } finally {
    if (timeoutId !== null && typeof clearTimeout === 'function') clearTimeout(timeoutId);
  }
}

function learnUrlAvailable(url) {
  let path = '';
  try {
    path = new URL(url).pathname;
  } catch {
    return false;
  }
  if (path.startsWith('/learn/articles')) return false; // admin-only library
  if (path.startsWith('/learn/tech')) return learnFlags?.tech === true;
  return true;
}

function learnSkillUrl(skill) {
  return `${learnOrigin()}${LEARN_SKILL_SEARCH_PATH}${encodeURIComponent(cleanText(skill, 60))}`;
}

// The Linear Job route for the current role: its pipeline when tracked, the
// workspace home otherwise.
function appPathForJob() {
  return state.job && isTrackedStatus(state.currentStatus) ? '/pipeline' : '';
}

function currentShareLink() {
  const job = state.job;
  if (!job) return '';
  return kit.shareableUrl(sanitizeJobUrl(job.canonicalUrl || job.url || job.source));
}

elements.copyLinkBtn?.addEventListener('click', async () => {
  const link = currentShareLink();
  if (!link) {
    setStatus('No job link on this page.', 'warn');
    return;
  }
  try {
    await writeClipboard(link);
    setStatus('Clean link copied.', 'ok');
  } catch (error) {
    setStatus(error?.message || 'Copy failed.', 'err');
  }
});

for (const [buttonId, textId, label] of [
  ['copyReferralPitch', 'pitchReferral', 'Referral ask'],
  ['copyThanksPitch', 'pitchThanks', 'Thank-you note'],
]) {
  elements[buttonId]?.addEventListener('click', async () => {
    const text = elements[textId]?.textContent;
    if (!text) return;
    await writeClipboard(text);
    setStatus(`${label} copied.`, 'ok');
  });
}

function renderCounter(target, text, { targetWords = 0 } = {}) {
  if (!target) return;
  const { words, chars } = kit.wordStats(text);
  target.hidden = words === 0;
  target.textContent = targetWords
    ? `${words} / ${targetWords} words · ${chars} characters`
    : `${words} word${words === 1 ? '' : 's'} · ${chars} characters`;
  target.dataset.over = String(Boolean(targetWords && words > targetWords));
}

function updateWritingCounters() {
  renderCounter(elements.coverLetterCount, elements.coverLetterOutput?.value, {
    targetWords: elements.coverLetterTone?.value === 'concise' ? 150 : 0,
  });
  renderCounter(elements.answerCount, elements.answerDraftOutput?.value);
}

for (const id of ['coverLetterOutput', 'answerDraftOutput', 'coverLetterTone']) {
  elements[id]?.addEventListener(
    id === 'coverLetterTone' ? 'change' : 'input',
    updateWritingCounters,
  );
}

function fileSlug(value) {
  return cleanText(value, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

elements.downloadCoverLetterBtn?.addEventListener('click', () => {
  const text = elements.coverLetterOutput?.value?.trim();
  if (!text) {
    setStatus('Generate or paste a cover letter first.', 'warn');
    return;
  }
  const name = [fileSlug(state.job?.company), fileSlug(state.job?.title), 'cover-letter']
    .filter(Boolean)
    .join('-');
  downloadFile(`${name}.txt`, `${text}\n`, 'text/plain');
  setStatus('Cover letter downloaded.', 'ok');
});

function renderCompanyResearch(job) {
  if (!elements.companyResearchLinks) return;
  const links = kit.researchLinks(job?.company);
  elements.companyResearch.hidden = links.length === 0;
  elements.companyResearchLinks.replaceChildren();
  for (const link of links) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-xs';
    button.textContent = link.label;
    button.title = `Search ${link.label} for ${cleanText(job?.company, 60)}`;
    button.addEventListener('click', () => extensionApi.tabs.create({ url: link.url }));
    elements.companyResearchLinks.append(button);
  }
}

async function readActivity() {
  const stored = await storageGet(ACTIVITY_KEY);
  return Array.isArray(stored?.[ACTIVITY_KEY]) ? stored[ACTIVITY_KEY] : [];
}

elements.copyRecapBtn?.addEventListener('click', async () => {
  try {
    await writeClipboard(kit.weeklyRecap(await readActivity(), weeklyGoal));
    setStatus('Weekly recap copied.', 'ok');
  } catch (error) {
    setStatus(error?.message || 'Copy failed.', 'err');
  }
});

elements.exportActivityBtn?.addEventListener('click', async () => {
  const activity = await readActivity().catch(() => []);
  if (!activity.length) {
    setStatus('Save or apply to a role to start your job-search log.', 'warn');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  // The BOM keeps Excel from garbling accented names (Société, Zürich).
  downloadFile(`job-search-log-${stamp}.csv`, `\uFEFF${kit.activityCsv(activity)}`, 'text/csv');
  setStatus(`Exported ${activity.length} entr${activity.length === 1 ? 'y' : 'ies'}.`, 'ok');
});

function prefersReducedMotion() {
  try {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

const CONFETTI_COLORS = ['#6d5efc', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#f97316'];

function celebrate() {
  const layer = elements.confettiLayer;
  if (!layer || prefersReducedMotion() || typeof setTimeout !== 'function') return;
  layer.replaceChildren();
  for (let i = 0; i < 36; i += 1) {
    const piece = document.createElement('i');
    piece.style.setProperty?.('--x', `${Math.round(Math.random() * 100)}%`);
    piece.style.setProperty?.('--drift', `${Math.round((Math.random() - 0.5) * 120)}px`);
    piece.style.setProperty?.('--spin', `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.setProperty?.('--delay', `${Math.round(Math.random() * 220)}ms`);
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    layer.append(piece);
  }
  layer.dataset.active = 'true';
  setTimeout(() => {
    layer.dataset.active = 'false';
    layer.replaceChildren();
  }, 1900);
}

// Once per week, the first time the Track card sees the goal met.
async function maybeCelebrateGoal(stats) {
  const week = dayKey(stats.weekStart || startOfDay(new Date()));
  const stored = await storageGet(GOAL_CELEBRATED_KEY);
  if (stored?.[GOAL_CELEBRATED_KEY] === week) return;
  await storageSet({ [GOAL_CELEBRATED_KEY]: week });
  celebrate();
  // The application that met the goal keeps its Undo.
  setStatus(`Weekly goal reached: ${stats.total} applications. Nice work!`, 'ok', {
    action: toastActionCurrent,
  });
}

// The service worker records the version an update came from (a fresh install
// records the current one), so the card shows once, and only after an update.
async function maybeShowWhatsNew() {
  if (!elements.whatsNewCard) return;
  const current = extensionApi?.runtime?.getManifest?.()?.version || '';
  const stored = await storageGet(SEEN_VERSION_KEY);
  const seen = stored?.[SEEN_VERSION_KEY];
  if (!seen) {
    if (current) await storageSet({ [SEEN_VERSION_KEY]: current });
    return;
  }
  if (current !== kit.WHATS_NEW.version || !kit.isNewerVersion(seen, current)) return;
  elements.whatsNewTitle.textContent = `New in ${current}`;
  elements.whatsNewList.replaceChildren();
  for (const item of kit.WHATS_NEW.items) {
    const li = document.createElement('li');
    li.textContent = item;
    elements.whatsNewList.append(li);
  }
  elements.whatsNewCard.hidden = false;
}

elements.dismissWhatsNew?.addEventListener('click', () => {
  elements.whatsNewCard.hidden = true;
  const current = extensionApi?.runtime?.getManifest?.()?.version || kit.WHATS_NEW.version;
  storageSet({ [SEEN_VERSION_KEY]: current }).catch(() => {});
});

let aiApplyPollTimer = null;

function stopAiApplyPoll() {
  if (aiApplyPollTimer !== null && typeof clearInterval === 'function') {
    clearInterval(aiApplyPollTimer);
    aiApplyPollTimer = null;
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', stopAiApplyPoll);
  window.addEventListener('pagehide', flushPendingNotesSaves);
}

async function initialize() {
  try {
    initTheme().catch(() => {});
    const settingsResult = await send('getSettings');
    state.settings = settingsResult.settings;
    elements.apiBase.value = state.settings.apiBase;
    elements.appBase.value = state.settings.appBase;
    updateConnectionIndicator();
    await loadRecentJobs().catch(() => renderRecentJobs());
    restoreSectionState();
    maybeShowWhatsNew().catch(() => {});
    loadSnapshots().catch(() => {});
    loadSnippets().catch(() => {});
    loadWeeklyGoal()
      .then(() => renderToday())
      .catch(() => {});
    showVersion();
    if (document.documentElement?.dataset?.surface !== 'popup' && elements.dockSidePanel) {
      elements.dockSidePanel.hidden = true;
    }
    refreshAiApply(true);
    let aiApplyPollInFlight = false;
    stopAiApplyPoll();
    if (typeof setInterval === 'function') {
      aiApplyPollTimer = setInterval(() => {
        if (aiApplyPollInFlight || document.visibilityState === 'hidden') return;
        aiApplyPollInFlight = true;
        Promise.resolve(refreshAiApply(false)).finally(() => {
          aiApplyPollInFlight = false;
        });
      }, AI_APPLY_POLL_MS);
    }
    const flagsReady = loadLearnFlags().catch(() => null);
    const sequence = ++inspectSequence;
    const [boot, result] = await Promise.all([
      send('getCompanionBootstrap').catch(() => null),
      send('inspect'),
      flagsReady,
    ]);
    if (sequence !== inspectSequence) return;
    if (boot) {
      state.bootstrap = boot;
      state.activeResumeId = boot.activeResumeId || '';
    }
    render(result);
    await recordRecentJob(result.job).catch(() => {});
    const savedTab = readViewPref('tab');
    if (aiApplySetupPage) {
      activateTab('apply');
      setStatus('Turn on AI Apply to allow HTTPS access and start your queued applications.', 'ok');
    } else if (savedTab && savedTab !== 'job' && TAB_KEYS.includes(savedTab)) activateTab(savedTab);
    else if (intelSectionOpen()) loadIntelAndPrep().catch(() => {});
  } catch (error) {
    elements.role.classList.remove('skeleton');
    elements.role.textContent = 'No job on this page';
    elements.company.textContent = '';
    elements.location.textContent = '';
    renderRecentJobs();
    syncControls();
    renderRoleEmptyState();
    elements.nextHint.textContent = friendlyInspectError(error);
    setStatus(friendlyInspectError(error), 'warn', { quiet: true });
  }
}

if (aiApplySetupPage) activateTab('apply');
initialize();
