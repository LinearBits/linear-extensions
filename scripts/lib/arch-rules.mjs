export const EXPECTED_REPO_URL = 'git+https://github.com/LinearBits/linear-extensions.git';
export const EXPECTED_BUGS_URL = 'https://github.com/LinearBits/linear-extensions/issues';
export const EXPECTED_LICENSE = 'AGPL-3.0-or-later';
export const MAX_LOC = 600;
export const MAX_ROOT_SCRIPT_LOC = 300;
export const HOST_IMPORT_PREFIXES = ['@/', '@erp/', '@job/', '@linearbits/web'];

/** Shrink-only baselines for legacy >600 LOC files; lower or delete as files shrink. */
export const FILE_SIZE_RATCHETS = {
  'extensions/creators/public/background.js': 1300,
  'extensions/creators/src/dock/Dock.tsx': 946,
  'extensions/creators/src/dock/DockTrays.tsx': 1091,
  'extensions/creators/src/teleprompter/TeleprompterHeaderBar.tsx': 690,
  'extensions/creators/src/teleprompter/TeleprompterModal.tsx': 1619,
  'extensions/creators/src/teleprompter/TeleprompterStudioDeck.tsx': 700,
  'extensions/creators/src/teleprompter/TeleprompterViewport.tsx': 711,
  'extensions/creators/src/teleprompter/promptTranscript.ts': 908,
  'extensions/creators/tests/backgroundImport.test.mjs': 1121,
  'extensions/job-companion/ai-apply-helpers.js': 670,
  'extensions/job-companion/ai-apply-page.js': 1902,
  'extensions/job-companion/ai-apply.js': 1492,
  'extensions/job-companion/background-features.js': 1398,
  'extensions/job-companion/background-outbox.js': 632,
  'extensions/job-companion/background-surfaces.js': 641,
  'extensions/job-companion/background.js': 1795,
  'extensions/job-companion/companion-kit.js': 828,
  'extensions/job-companion/extract.js': 2911,
  'extensions/job-companion/fill.js': 2279,
  'extensions/job-companion/job-overlay.js': 893,
  'extensions/job-companion/popup-apply.js': 815,
  'extensions/job-companion/popup-format.js': 830,
  'extensions/job-companion/popup-insights.js': 1159,
  'extensions/job-companion/popup-track.js': 1319,
  'extensions/job-companion/popup.js': 1698,
  'extensions/job-companion/tests/aiApplyRunner.test.ts': 2475,
  'extensions/job-companion/tests/background.test.mjs': 1769,
  'extensions/job-companion/tests/browser/realChrome.e2e.mjs': 1834,
  'extensions/job-companion/tests/extract.test.mjs': 1156,
  'extensions/job-companion/tests/fill.test.mjs': 900,
  'extensions/job-companion/tests/popup.test.mjs': 1498,
  'extensions/job-companion/tests/sender-auth.test.mjs': 669,
  'modules/course-workbench/src/index.test.tsx': 1049,
  'modules/study-journal/src/index.test.tsx': 1053,
  'packages/recording-tools/src/RecordingTools.test.tsx': 1026,
  'packages/recording-tools/src/RecordingTools.tsx': 1903,
  'packages/recording-tools/src/tools/RecordingDeckTabs.tsx': 693,
};

export const MODULE_RULES = {
  'study-journal': {
    allowedProd: new Set(['react', 'react-dom', 'lucide-react', '@linearbits/sdk']),
    allowedTest: new Set(['vitest', '@testing-library/react', 'happy-dom']),
    leafFiles: new Set(['flag.ts', 'format.ts', 'journalClient.ts']),
  },
  'course-workbench': {
    allowedProd: new Set(['react', 'react-dom', 'lucide-react', '@linearbits/sdk']),
    allowedTest: new Set(['vitest', '@testing-library/react', 'happy-dom']),
    leafFiles: new Set(['format.ts', 'spacedRepetition.ts', 'calculators.ts', 'glossaryTerms.ts']),
  },
  'animation-hub': {
    allowedProd: new Set([
      'react',
      'react-dom',
      'lucide-react',
      '@codemirror/lang-javascript',
      '@uiw/react-codemirror',
      '@xyflow/react',
      'clsx',
      'tailwind-merge',
      '@linearbits/sdk',
      '@linearbits/shared',
      '@linear-anim/runtime',
      '@linear-anim/animations',
    ]),
    allowedTest: new Set(['vitest', '@testing-library/react', 'happy-dom']),
    manifestLeaf: 'module.ts',
    apiPrefix: 'hub/api/',
  },
};
