import type { TeleprompterSettings } from './types';

const PROMPTER_SETTINGS_KEY = 'linear-youtube-studio:prompter-settings:v2';

const DEFAULT_TELEPROMPTER_SETTINGS: TeleprompterSettings = {
  wpm: 145,
  countInSeconds: 0,
  scrollSpeedPx: 38,
  fontSize: 38,
  lineHeight: 1.55,
  mirrorX: false,
  mirrorY: false,
  eyeLinePercent: 34,
  showEyeLine: true,
  showCues: true,
  uppercase: false,
  theme: 'studio-dark',
  surfaceOpacity: 45,
  mode: 'Auto WPM Karaoke',
  windowMode: 'docked',
  popOut: true,
  recordMic: false,
  focusLines: false,
  columnWidth: 'wide',
  speedRamp: false,
  punctuationPause: 'natural',
  chapterPauseMs: 0,
  autoPauseOnDemo: false,
  phraseChunkWords: 1,
  countInBeep: false,
  targetDurationSec: 300,
  loopStartLine: null,
  loopEndLine: null,
  bionicReading: false,
  fontFamily: 'sans',
  fontWeight: 'medium',
  letterSpacing: 'normal',
  textAlign: 'left',
  focusWindowSize: 3,
  readingRuler: false,
  cameraTargetPosition: 'off',
  highlightNumbers: false,
  showPhonetics: true,
  glassBlurPx: 14,
  fillerDetector: true,
  overtimeAlertMin: 0,
  showSubChapterMinimap: true,
  showLineNumbers: true,
  redlineMode: 'speculate',
  gamepadEnabled: false,
  autoHideControlsOnPlay: false,
  pipPresetSize: 'standard',
};

export function loadTeleprompterSettings(): TeleprompterSettings {
  if (typeof window === 'undefined') return DEFAULT_TELEPROMPTER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(PROMPTER_SETTINGS_KEY);
    if (!raw) return DEFAULT_TELEPROMPTER_SETTINGS;
    const stored = JSON.parse(raw) as Partial<TeleprompterSettings>;
    return {
      ...DEFAULT_TELEPROMPTER_SETTINGS,
      ...stored,
      surfaceOpacity:
        typeof stored.surfaceOpacity === 'number' && Number.isFinite(stored.surfaceOpacity)
          ? Math.min(90, Math.max(20, stored.surfaceOpacity))
          : DEFAULT_TELEPROMPTER_SETTINGS.surfaceOpacity,
    };
  } catch {
    return DEFAULT_TELEPROMPTER_SETTINGS;
  }
}

export function persistTeleprompterSettings(
  next: Partial<TeleprompterSettings>,
): TeleprompterSettings {
  const merged = { ...loadTeleprompterSettings(), ...next };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PROMPTER_SETTINGS_KEY, JSON.stringify(merged));
    } catch {
      // Settings still apply for this session.
    }
  }
  return merged;
}
