import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Remote control seam for the site-wide recording overlay. The YouTube Studio
 * teleprompter (often in an always-on-top picture-in-picture window, outside
 * the captured tab) drives the laser/highlight/zoom tools through these
 * events, and the overlay hides its own panel while a remote is attached so
 * the controls never land in the recording.
 */

export type RecordingTool =
  | 'pointer'
  | 'laser'
  | 'highlight'
  | 'pen'
  | 'vanish'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'step'
  | 'text'
  | 'stamp'
  | 'erase'
  | 'zoom'
  | 'spotlight'
  | 'blur'
  | 'loupe'
  | 'measure'
  | 'zap'
  | 'dom-snap';

export type RecordingBoardMode =
  'off' | 'blackboard' | 'whiteboard' | 'blueprint' | 'dots' | 'split-board';

export type RecordingGridMode = 'off' | 'thirds' | 'golden' | 'square' | 'center';

export type RecordingSafeFrame = 'off' | '16:9' | '9:16' | '4:3';

export type RecordingSpotlightShape = 'rect' | 'rounded' | 'circle';

export type RecordingStrokeStyle = 'solid' | 'dashed' | 'glow';

export type RecordingPageFilter = 'none' | 'grayscale' | 'contrast' | 'invert' | 'sepia';

export type RecordingDockPosition =
  'bottom-right' | 'bottom-center' | 'top-center' | 'left' | 'right';

export const ALL_RECORDING_TOOLS: ReadonlyArray<{
  id: RecordingTool;
  label: string;
  key: string;
  category: 'draw' | 'optics' | 'dom';
}> = [
  { id: 'pointer', label: 'Interact', key: '', category: 'draw' },
  { id: 'laser', label: 'Laser', key: 'L', category: 'draw' },
  { id: 'highlight', label: 'Highlight', key: 'H', category: 'draw' },
  { id: 'pen', label: 'Precision pen', key: 'P', category: 'draw' },
  { id: 'vanish', label: 'Vanishing ink', key: 'V', category: 'draw' },
  { id: 'arrow', label: 'Smart arrow', key: 'A', category: 'draw' },
  { id: 'rect', label: 'Box frame', key: 'B', category: 'draw' },
  { id: 'ellipse', label: 'Circle / ellipse', key: 'O', category: 'draw' },
  { id: 'line', label: 'Straight line', key: 'I', category: 'draw' },
  { id: 'step', label: 'Step badge ①', key: 'N', category: 'draw' },
  { id: 'text', label: 'Text callout', key: 'T', category: 'draw' },
  { id: 'stamp', label: 'Verdict stamp', key: 'M', category: 'draw' },
  { id: 'erase', label: 'Erase', key: 'E', category: 'draw' },
  { id: 'zoom', label: 'Zoom region', key: 'Z', category: 'optics' },
  { id: 'spotlight', label: 'Spotlight', key: 'S', category: 'optics' },
  { id: 'loupe', label: 'Magnifier loupe', key: 'G', category: 'optics' },
  { id: 'measure', label: 'Pixel ruler', key: 'D', category: 'optics' },
  { id: 'blur', label: 'Privacy blur', key: 'X', category: 'dom' },
  { id: 'zap', label: 'Element zapper', key: 'K', category: 'dom' },
  { id: 'dom-snap', label: 'DOM inspector', key: 'F', category: 'dom' },
];

export const HIGHLIGHT_COLORS = [
  '#ffe66d',
  '#62e9ff',
  '#ff8dc6',
  '#34d399',
  '#fb923c',
  '#c084fc',
  '#f87171',
  '#ffffff',
] as const;

export const HIGHLIGHT_COLOR_NAMES = [
  'Yellow',
  'Cyan',
  'Pink',
  'Emerald',
  'Orange',
  'Violet',
  'Red',
  'White',
] as const;

export const STAMP_PRESETS = ['✅', '❌', '⚠️', '🔥', '💡', '🎯', '🐛', '⚡'] as const;

export type RecordingArrowStyle = 'straight' | 'curved' | 'double';
export type RecordingBlurStyle = 'gaussian' | 'pixelate';
export type RecordingHighlightBlend = 'multiply' | 'screen' | 'normal';
export type RecordingCalloutSize = 'standard' | 'large' | 'display';
export type RecordingCalloutTheme = 'dark' | 'accent' | 'outline';
export type RecordingLetterboxRatio = '2.39:1' | '1.85:1' | '1:1' | 'cinema';

export type RecordingToolsCommand =
  | { type: 'select'; tool: RecordingTool }
  | { type: 'color'; color: string }
  | { type: 'custom-color'; color: string }
  | { type: 'stroke-width'; width: number }
  | { type: 'stroke-style'; style: RecordingStrokeStyle }
  | { type: 'stamp-char'; stamp: string }
  | { type: 'text-prompt'; text: string }
  | { type: 'zoom-preset'; scale: number }
  | { type: 'spotlight-shape'; shape: RecordingSpotlightShape }
  | { type: 'spotlight-darkness'; darkness: number }
  | { type: 'toggle-spotlight-pulse' }
  | { type: 'vanish-duration'; duration: number }
  | { type: 'arrow-style'; style: RecordingArrowStyle }
  | { type: 'loupe-config'; factor?: number; radius?: number }
  | { type: 'blur-style'; style: RecordingBlurStyle }
  | { type: 'highlight-blend'; mode: RecordingHighlightBlend }
  | { type: 'callout-style'; size?: RecordingCalloutSize; theme?: RecordingCalloutTheme }
  | { type: 'trigger-count-in'; seconds?: number }
  | { type: 'letterbox-ratio'; ratio: RecordingLetterboxRatio }
  | { type: 'set-lower-third'; title: string; subtitle?: string }
  | { type: 'set-watermark'; text: string }
  | { type: 'toggle-reading-guide' }
  | { type: 'toggle-crosshair' }
  | { type: 'grid-mode'; grid: RecordingGridMode }
  | { type: 'safe-frame'; frame: RecordingSafeFrame }
  | { type: 'toggle-click-ripple' }
  | { type: 'toggle-cursor-halo' }
  | { type: 'toggle-keystroke-hud' }
  | { type: 'toggle-comet-trail' }
  | { type: 'board-mode'; board: RecordingBoardMode }
  | { type: 'toggle-lower-third'; title?: string; subtitle?: string }
  | { type: 'toggle-watermark'; text?: string }
  | { type: 'toggle-complexity-badge'; time?: string; space?: string }
  | { type: 'toggle-letterbox' }
  | { type: 'toggle-agenda-card'; items?: string[] }
  | { type: 'auto-redact-secrets' }
  | { type: 'restore-zapped' }
  | { type: 'toggle-design-mode' }
  | { type: 'page-filter'; filter: RecordingPageFilter }
  | { type: 'toggle-freeze-animations' }
  | { type: 'toggle-scroll-lock' }
  | { type: 'toggle-auto-scroll'; speed?: number }
  | {
      type: 'timer-action';
      action: 'toggle' | 'start' | 'pause' | 'reset' | 'preset';
      seconds?: number;
    }
  | { type: 'save-scene'; slot: number }
  | { type: 'load-scene'; slot: number }
  | { type: 'export-svg' }
  | { type: 'request-snapshot'; format?: 'png' | 'data-url' }
  /** Right-click "focus on this": a page element's viewport rect from the capture extension. */
  | {
      type: 'focus-rect';
      mode: 'spotlight' | 'zoom' | 'frame' | 'blur';
      rect: { x: number; y: number; width: number; height: number };
    }
  | { type: 'zap-point'; x: number; y: number }
  | { type: 'dock-position'; position: RecordingDockPosition }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'clear' }
  | { type: 'reset-all' }
  | { type: 'reset-zoom' }
  | { type: 'close' };

export interface RecordingToolsSnapshot {
  open: boolean;
  tool: RecordingTool;
  color: string;
  marks: number;
  zoomScale: number | null;
  spotlight: boolean;
  canUndo: boolean;
  canRedo: boolean;
  strokeWidth?: number;
  strokeStyle?: RecordingStrokeStyle;
  activeStamp?: string;
  spotlightShape?: RecordingSpotlightShape;
  spotlightPulse?: boolean;
  vanishDuration?: number;
  arrowStyle?: RecordingArrowStyle;
  loupeFactor?: number;
  loupeRadius?: number;
  blurStyle?: RecordingBlurStyle;
  highlightBlend?: RecordingHighlightBlend;
  calloutSize?: RecordingCalloutSize;
  calloutTheme?: RecordingCalloutTheme;
  letterboxRatio?: RecordingLetterboxRatio;
  lowerThirdTitle?: string;
  lowerThirdSubtitle?: string;
  watermarkText?: string;
  countInActive?: boolean;
  boardMode?: RecordingBoardMode;
  gridMode?: RecordingGridMode;
  safeFrame?: RecordingSafeFrame;
  readingGuide?: boolean;
  crosshair?: boolean;
  clickRipple?: boolean;
  cursorHalo?: boolean;
  keystrokeHud?: boolean;
  cometTrail?: boolean;
  lowerThird?: boolean;
  watermark?: boolean;
  complexityBadge?: boolean;
  letterbox?: boolean;
  agendaCard?: boolean;
  autoRedactedCount?: number;
  zappedCount?: number;
  designMode?: boolean;
  pageFilter?: RecordingPageFilter;
  freezeAnimations?: boolean;
  scrollLock?: boolean;
  autoScroll?: boolean;
  timerVisible?: boolean;
  timerRunning?: boolean;
  timerSeconds?: number;
  savedSlots?: number[];
  dockPosition?: RecordingDockPosition;
}

export const RECORDING_TOOLS_COMMAND_EVENT = 'linearbits:recording-tools-command';
const STATE_EVENT = 'linearbits:recording-tools-state';
const REMOTE_EVENT = 'linearbits:recording-tools-remote';

let lastSnapshot: RecordingToolsSnapshot | null = null;
let remoteHolders = 0;
const EMPTY_SITE_SNAPSHOT: RecordingToolsSnapshot = {
  open: false,
  tool: 'pointer',
  color: HIGHLIGHT_COLORS[0],
  marks: 0,
  zoomScale: null,
  spotlight: false,
  canUndo: false,
  canRedo: false,
};

function isToolsSnapshot(value: unknown): value is RecordingToolsSnapshot {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<RecordingToolsSnapshot>;
  return (
    typeof state.open === 'boolean' &&
    ALL_RECORDING_TOOLS.some((entry) => entry.id === state.tool) &&
    typeof state.color === 'string' &&
    (HIGHLIGHT_COLORS.some((color) => color === state.color) ||
      /^#[0-9a-fA-F]{6}$/.test(state.color)) &&
    typeof state.marks === 'number' &&
    Number.isSafeInteger(state.marks) &&
    state.marks >= 0 &&
    (state.zoomScale === null ||
      (typeof state.zoomScale === 'number' && Number.isFinite(state.zoomScale))) &&
    typeof state.spotlight === 'boolean' &&
    typeof state.canUndo === 'boolean' &&
    typeof state.canRedo === 'boolean'
  );
}

function sendRecordingToolsCommand(command: RecordingToolsCommand): void {
  window.dispatchEvent(new CustomEvent(RECORDING_TOOLS_COMMAND_EVENT, { detail: command }));
}

/** Called by the overlay on every state change; `null` when it unmounts. */
export function publishRecordingToolsState(snapshot: RecordingToolsSnapshot | null): void {
  lastSnapshot = snapshot;
  window.dispatchEvent(new CustomEvent(STATE_EVENT, { detail: snapshot }));
}

export function isRecordingToolsRemoteAttached(): boolean {
  return (
    remoteHolders > 0 ||
    (typeof document !== 'undefined' &&
      document.documentElement.dataset.linearbitsCaptureRemote === 'true')
  );
}

export function subscribeRecordingToolsRemote(listener: (attached: boolean) => void): () => void {
  const onChange = () => listener(isRecordingToolsRemoteAttached());
  window.addEventListener(REMOTE_EVENT, onChange);
  return () => window.removeEventListener(REMOTE_EVENT, onChange);
}

function attachRemote(): () => void {
  remoteHolders += 1;
  window.dispatchEvent(new Event(REMOTE_EVENT));
  let released = false;
  return () => {
    if (released) return;
    released = true;
    remoteHolders = Math.max(0, remoteHolders - 1);
    window.dispatchEvent(new Event(REMOTE_EVENT));
  };
}

/**
 * Attach as the overlay's remote. `snapshot` is null while no overlay is
 * mounted (signed-out, impersonating), so callers hide their tool strip.
 */
export function useRecordingToolsRemote(enabled = true, preferExternal = false) {
  const [localSnapshot, setLocalSnapshot] = useState<RecordingToolsSnapshot | null>(
    () => lastSnapshot,
  );
  const [external, setExternal] = useState<{
    target: string;
    snapshot: RecordingToolsSnapshot | null;
  } | null>(null);
  const bridgeId = useRef(0);
  const lastBridgeResponse = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const onState = (event: Event) =>
      setLocalSnapshot((event as CustomEvent<RecordingToolsSnapshot | null>).detail);
    window.addEventListener(STATE_EVENT, onState);
    setLocalSnapshot(lastSnapshot);
    const release = attachRemote();
    return () => {
      window.removeEventListener(STATE_EVENT, onState);
      release();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !preferExternal) {
      setExternal(null);
      return;
    }
    const activeBridgeId = bridgeId;
    let lastReply = Date.now();
    const query = () => {
      if (Date.now() - lastReply > 5000) setExternal(null);
      window.postMessage(
        { source: 'linearbits-capture-app', type: 'query', id: ++bridgeId.current },
        location.origin,
      );
    };
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (
        event.source !== window ||
        event.origin !== location.origin ||
        data?.source !== 'linearbits-capture-extension' ||
        !Number.isSafeInteger(data.id) ||
        data.id < lastBridgeResponse.current
      )
        return;
      lastBridgeResponse.current = data.id;
      lastReply = Date.now();
      if (
        data.ok &&
        typeof data.target === 'string' &&
        data.target.length > 0 &&
        data.target.length <= 255
      )
        setExternal({
          target: data.target,
          snapshot: isToolsSnapshot(data.snapshot) ? data.snapshot : null,
        });
      else setExternal(null);
    };
    window.addEventListener('message', onMessage);
    document.addEventListener('visibilitychange', query);
    const interval = window.setInterval(query, 1500);
    query();
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', query);
      window.postMessage(
        { source: 'linearbits-capture-app', type: 'detach', id: ++activeBridgeId.current },
        location.origin,
      );
    };
  }, [enabled, preferExternal]);

  const send = useCallback(
    (command: RecordingToolsCommand) => {
      if (enabled && preferExternal && external) {
        window.postMessage(
          { source: 'linearbits-capture-app', type: 'command', id: ++bridgeId.current, command },
          location.origin,
        );
      } else sendRecordingToolsCommand(command);
    },
    [enabled, external, preferExternal],
  );

  return {
    snapshot:
      preferExternal && external ? (external.snapshot ?? EMPTY_SITE_SNAPSHOT) : localSnapshot,
    send,
    target: preferExternal ? (external?.target ?? null) : null,
  };
}

/** Alt+Shift shortcut letter → command, shared by the overlay and its remotes. */
export function recordingShortcutCommand(key: string): RecordingToolsCommand | null {
  const tool = ALL_RECORDING_TOOLS.find((entry) => entry.key && entry.key.toLowerCase() === key);
  if (tool) return { type: 'select', tool: tool.id };
  if (key === 'c') return { type: 'clear' };
  if (key === 'u') return { type: 'undo' };
  if (key === 'y') return { type: 'redo' };
  if (key === '0') return { type: 'reset-zoom' };
  if (key === 'w') return { type: 'board-mode', board: 'blackboard' };
  return null;
}

export function shortcutKeyFromEvent(event: KeyboardEvent): string {
  if (event.code.startsWith('Key')) return event.code.slice(3).toLowerCase();
  if (event.code === 'Digit0') return '0';
  return event.key.toLowerCase();
}
