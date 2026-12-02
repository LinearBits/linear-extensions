import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  CircleDot,
  Eraser,
  EyeOff,
  Focus,
  Highlighter,
  Maximize2,
  Minimize2,
  MousePointer2,
  Redo2,
  Scan,
  Undo2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_NAMES,
  RECORDING_TOOLS_COMMAND_EVENT,
  STAMP_PRESETS,
  isRecordingToolsRemoteAttached,
  publishRecordingToolsState,
  recordingShortcutCommand,
  shortcutKeyFromEvent,
  subscribeRecordingToolsRemote,
  type RecordingArrowStyle,
  type RecordingBlurStyle,
  type RecordingBoardMode,
  type RecordingCalloutSize,
  type RecordingCalloutTheme,
  type RecordingDockPosition,
  type RecordingGridMode,
  type RecordingHighlightBlend,
  type RecordingLetterboxRatio,
  type RecordingPageFilter,
  type RecordingSafeFrame,
  type RecordingSpotlightShape,
  type RecordingStrokeStyle,
  type RecordingToolsCommand,
} from './useRecordingToolsRemote';
import './recordingTools.css';
import { EMPTY_LIVE, createLiveStore, type LiveGesture } from './tools/liveStore';
import {
  badgeContains,
  rectBetween,
  rectContains,
  shapeContains,
  strokeContains,
} from './tools/recordingGeometry';
import { LiveSelection } from './tools/RecordingOverlayLayers';
import { RecordingStageOverlays } from './tools/RecordingStageOverlays';
import { RecordingDeckTabs } from './tools/RecordingDeckTabs';
import {
  CIRCLED_NUMBERS,
  EMPTY_VISUAL,
  commitVisual,
  isEditable,
  sameVisual,
  type BadgeItem,
  type Point,
  type ShapeItem,
  type Stroke,
  type Tool,
  type ToolsTab,
  type VisualHistory,
  type VisualState,
} from './tools/recordingTypes';
import { RECORDING_UI_SELECTOR, redactSecretsIn } from './tools/secretRedaction';

export function RecordingTools({
  showLauncher = true,
  initialOpen = false,
  portalTarget,
  zoomTarget,
}: {
  showLauncher?: boolean;
  initialOpen?: boolean;
  portalTarget?: Element | DocumentFragment;
  zoomTarget?: HTMLElement;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [hudVisible, setHudVisible] = useState(true);
  const [compactHud, setCompactHud] = useState(false);
  const [activeTab, setActiveTab] = useState<ToolsTab>('draw');
  const [dockPosition, setDockPosition] = useState<RecordingDockPosition>('bottom-right');
  const [tool, setTool] = useState<Tool>('pointer');
  const [color, setColor] = useState<string>(HIGHLIGHT_COLORS[0]);
  const [strokeWidth, setStrokeWidth] = useState<number>(22);
  const [strokeStyle, setStrokeStyle] = useState<RecordingStrokeStyle>('solid');
  const [activeStamp, setActiveStamp] = useState<string>(STAMP_PRESETS[0]);
  const [calloutText, setCalloutText] = useState<string>('Key invariant');

  // Optics & Guides state
  const [spotlightShape, setSpotlightShape] = useState<RecordingSpotlightShape>('rounded');
  const [spotlightDarkness, setSpotlightDarkness] = useState<number>(68);
  const [readingGuide, setReadingGuide] = useState<boolean>(false);
  const [crosshair, setCrosshair] = useState<boolean>(false);
  const [gridMode, setGridMode] = useState<RecordingGridMode>('off');
  const [safeFrame, setSafeFrame] = useState<RecordingSafeFrame>('off');
  const [clickRipple, setClickRipple] = useState<boolean>(false);
  const [cursorHalo, setCursorHalo] = useState<boolean>(false);
  const [keystrokeHud, setKeystrokeHud] = useState<boolean>(false);
  const [cometTrail, setCometTrail] = useState<boolean>(false);

  // Boards & Broadcast Overlays state
  const [boardMode, setBoardMode] = useState<RecordingBoardMode>('off');
  const [lowerThird, setLowerThird] = useState<boolean>(false);
  const [lowerThirdTitle, setLowerThirdTitle] = useState<string>('LinearBits Studio');
  const [lowerThirdSub, setLowerThirdSub] = useState<string>(
    'One-Pass Invariant & Visual Walkthrough',
  );
  const [watermark, setWatermark] = useState<boolean>(false);
  const [watermarkText, setWatermarkText] = useState<string>('LINEARBITS STUDIO · LIVE');
  const [complexityBadge, setComplexityBadge] = useState<boolean>(false);
  const [complexityTime, setComplexityTime] = useState<string>('O(n)');
  const [complexitySpace, setComplexitySpace] = useState<string>('O(1)');
  const [letterbox, setLetterbox] = useState<boolean>(false);
  const [agendaCard, setAgendaCard] = useState<boolean>(false);
  const [agendaItems, setAgendaItems] = useState<Array<{ text: string; done: boolean }>>([
    { text: '1. Frame the problem & naive trap', done: false },
    { text: '2. Prove the visual invariant', done: false },
    { text: '3. Trace dry-run & edge cases', done: false },
    { text: '4. Complexity & final code', done: false },
  ]);

  // DOM & Privacy state
  const [autoRedactedCount, setAutoRedactedCount] = useState<number>(0);
  const [autoRedact, setAutoRedact] = useState(false);
  const [zappedCount, setZappedCount] = useState<number>(0);
  const [designMode, setDesignMode] = useState<boolean>(false);
  const [pageFilter, setPageFilter] = useState<RecordingPageFilter>('none');
  const [freezeAnimations, setFreezeAnimations] = useState<boolean>(false);
  const [scrollLock, setScrollLock] = useState<boolean>(false);
  const [autoScroll, setAutoScroll] = useState<boolean>(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<number>(2);

  // Presenter Timer & Scene Slots state
  const [timerVisible, setTimerVisible] = useState<boolean>(false);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerSeconds, setTimerSeconds] = useState<number>(300);
  const [timerMode, setTimerMode] = useState<'countdown' | 'stopwatch'>('countdown');
  const [savedScenes, setSavedScenes] = useState<Record<number, VisualState>>({});

  // Enhanced Optics, Drawing & Presentation States
  const [vanishDuration, setVanishDuration] = useState<number>(3000);
  const [arrowStyle, setArrowStyle] = useState<RecordingArrowStyle>('straight');
  const [loupeFactor, setLoupeFactor] = useState<number>(2.5);
  const [loupeRadius, setLoupeRadius] = useState<number>(75);
  const [blurStyle, setBlurStyle] = useState<RecordingBlurStyle>('gaussian');
  const [highlightBlend, setHighlightBlend] = useState<RecordingHighlightBlend>('multiply');
  const [calloutSize, setCalloutSize] = useState<RecordingCalloutSize>('standard');
  const [calloutTheme, setCalloutTheme] = useState<RecordingCalloutTheme>('dark');
  const [spotlightPulse, setSpotlightPulse] = useState<boolean>(false);
  const [letterboxRatio, setLetterboxRatio] = useState<RecordingLetterboxRatio>('cinema');
  const [countInSeconds, setCountInSeconds] = useState<number | null>(null);
  const countInTimer = useRef<number>(0);

  // Ephemeral visual FX state
  const [vanishingStrokes, setVanishingStrokes] = useState<Array<Stroke & { expiresAt: number }>>(
    [],
  );
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [pressedKeys, setPressedKeys] = useState<string[]>([]);
  // Cursor, laser, comet, DOM snap and the gesture in progress: see LiveGesture.
  const [live] = useState(createLiveStore);

  const [history, setHistory] = useState<VisualHistory>({
    past: [],
    present: EMPTY_VISUAL,
    future: [],
  });
  const { strokes, shapes, badges, blurs, spotlight, zoom } = history.present;

  // A teleprompter remote owns the controls; the on-page panel would end up in the capture.
  const [remote, setRemote] = useState(isRecordingToolsRemoteAttached);
  const wasRemote = useRef(remote);
  const nextStrokeId = useRef(1);
  const eraseBefore = useRef<VisualState | null>(null);
  const activePointerId = useRef<number | null>(null);
  const zappedElementsRef = useRef<Array<{ el: HTMLElement; prevDisplay: string }>>([]);
  const redactedElementsRef = useRef<Array<{ el: HTMLElement; prevFilter: string }>>([]);
  const rootStyle = useRef<{
    transform: string;
    transformOrigin: string;
    transition: string;
  } | null>(null);

  const totalMarks = useMemo(
    () => strokes.length + shapes.length + badges.length + blurs.length,
    [strokes.length, shapes.length, badges.length, blurs.length],
  );

  const finishErase = useCallback(() => {
    const before = eraseBefore.current;
    eraseBefore.current = null;
    if (!before) return;
    setHistory((current) =>
      sameVisual(current.present, before)
        ? current
        : {
            past: [...current.past.slice(-49), before],
            present: current.present,
            future: [],
          },
    );
  }, []);

  // Ends a stroke, drag or erase in progress when the tool changes under it: the
  // capture surface may unmount (or change tool) before its pointerup arrives.
  const endGesture = useCallback(() => {
    finishErase();
    activePointerId.current = null;
    live.set({ start: null, end: null, draft: null, domHover: null });
  }, [finishErase, live]);

  const undo = useCallback(() => {
    finishErase();
    setHistory((current) => {
      const previous = current.past.at(-1);
      if (!previous) return current;
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future].slice(0, 50),
      };
    });
  }, [finishErase]);

  const redo = useCallback(() => {
    finishErase();
    setHistory((current) => {
      const next = current.future[0];
      if (!next) return current;
      return {
        past: [...current.past.slice(-49), current.present],
        present: next,
        future: current.future.slice(1),
      };
    });
  }, [finishErase]);

  const clear = useCallback(() => {
    finishErase();
    activePointerId.current = null;
    setHistory((current) => commitVisual(current, EMPTY_VISUAL));
    setVanishingStrokes([]);
    live.set({ draft: null, start: null, end: null });
  }, [finishErase, live]);

  const restoreAllDomChanges = useCallback(() => {
    for (const item of zappedElementsRef.current) {
      item.el.style.display = item.prevDisplay;
    }
    zappedElementsRef.current = [];
    setZappedCount(0);

    for (const item of redactedElementsRef.current) {
      item.el.style.filter = item.prevFilter;
    }
    redactedElementsRef.current = [];
    setAutoRedactedCount(0);
    setAutoRedact(false);

    if (typeof document !== 'undefined') {
      try {
        document.designMode = 'off';
      } catch {
        // Ignore in restricted frames
      }
      delete document.documentElement.dataset.linearbitsRecordingFilter;
      delete document.documentElement.dataset.linearbitsFreezeAnimations;
    }
    setDesignMode(false);
    setPageFilter('none');
    setFreezeAnimations(false);
    setScrollLock(false);
    setAutoScroll(false);
  }, []);

  const toggleAutoRedactSecrets = useCallback(() => setAutoRedact((on) => !on), []);

  // While auto-redact is on, whatever renders later (a route change, a dialog, a
  // re-rendered row) is blurred too, before it paints: the button stays lit for
  // the whole take, so the protection has to last as long.
  useEffect(() => {
    if (!autoRedact || typeof document === 'undefined') return;
    const redacted = redactedElementsRef.current;
    redactSecretsIn([document.body], redacted);
    setAutoRedactedCount(redacted.length);
    const observer =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver((records) => {
            const roots = new Set<Element>();
            for (const record of records) {
              const target =
                record.type === 'characterData'
                  ? record.target.parentElement
                  : record.target instanceof Element
                    ? record.target
                    : null;
              if (target && !target.closest(RECORDING_UI_SELECTOR)) roots.add(target);
            }
            if (roots.size === 0) return;
            // A detached element gets its own filter back: re-attached later (a
            // cached view), it would otherwise stay blurred after redaction ends.
            const kept = redactedElementsRef.current.filter((item) => {
              if (item.el.isConnected) return true;
              item.el.style.filter = item.prevFilter;
              return false;
            });
            const pruned = kept.length !== redactedElementsRef.current.length;
            redactedElementsRef.current = kept;
            if (redactSecretsIn(roots, kept) || pruned) setAutoRedactedCount(kept.length);
          });
    observer?.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => {
      observer?.disconnect();
      for (const item of redactedElementsRef.current) {
        item.el.style.filter = item.prevFilter;
      }
      redactedElementsRef.current = [];
      setAutoRedactedCount(0);
    };
  }, [autoRedact]);

  const restoreZappedElements = useCallback(() => {
    for (const item of zappedElementsRef.current) {
      item.el.style.display = item.prevDisplay;
    }
    zappedElementsRef.current = [];
    setZappedCount(0);
  }, []);

  const triggerCountIn = useCallback((seconds = 3) => {
    window.clearTimeout(countInTimer.current);
    const tick = (remaining: number) => {
      if (remaining <= 0) {
        setCountInSeconds(0);
        countInTimer.current = window.setTimeout(() => setCountInSeconds(null), 850);
        return;
      }
      setCountInSeconds(remaining);
      countInTimer.current = window.setTimeout(() => tick(remaining - 1), 1000);
    };
    tick(seconds);
  }, []);

  const exportPngSnapshot = useCallback(async () => {
    const svgEl = (portalTarget ?? document).querySelector('[data-testid="recording-ink"]');
    if (!svgEl) return;
    const exportSvg = svgEl.cloneNode(true) as SVGSVGElement;
    exportSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // The on-page layer is sized by CSS, which the serialized copy loses: without
    // its own size the image falls back to 300×150 and the ink lands as a thumbnail.
    const width = window.innerWidth;
    const height = window.innerHeight;
    exportSvg.setAttribute('width', String(width));
    exportSvg.setAttribute('height', String(height));
    const content = exportSvg.outerHTML;
    const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * (window.devicePixelRatio || 1);
      canvas.height = height * (window.devicePixelRatio || 1);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          void (async () => {
            if (navigator.clipboard && 'ClipboardItem' in window) {
              try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
              } catch {
                // Ignore clipboard failure and continue to download
              }
            }
            const pngUrl = URL.createObjectURL(pngBlob);
            const link = document.createElement('a');
            link.href = pngUrl;
            link.download = `linearbits-take-${Date.now()}.png`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
          })();
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }, [portalTarget]);

  const exportSvgSnapshot = useCallback(() => {
    const svgEl = (portalTarget ?? document).querySelector('[data-testid="recording-ink"]');
    const exportSvg = svgEl?.cloneNode(true) as SVGSVGElement | undefined;
    exportSvg?.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const content = exportSvg
      ? exportSvg.outerHTML
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${window.innerWidth} ${window.innerHeight}"></svg>`;
    const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `linearbits-annotations-${Date.now()}.svg`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [portalTarget]);

  const resetAll = useCallback(() => {
    window.clearTimeout(countInTimer.current);
    setCountInSeconds(null);
    eraseBefore.current = null;
    activePointerId.current = null;
    setHistory({ past: [], present: EMPTY_VISUAL, future: [] });
    setVanishingStrokes([]);
    setRipples([]);
    setPressedKeys([]);
    live.set(EMPTY_LIVE);
    setTool('pointer');
    setHudVisible(true);
    setCompactHud(false);
    setBoardMode('off');
    setGridMode('off');
    setSafeFrame('off');
    setReadingGuide(false);
    setCrosshair(false);
    setClickRipple(false);
    setCursorHalo(false);
    setKeystrokeHud(false);
    setCometTrail(false);
    setLowerThird(false);
    setWatermark(false);
    setComplexityBadge(false);
    setLetterbox(false);
    setAgendaCard(false);
    setAgendaItems((items) => items.map((item) => ({ ...item, done: false })));
    setTimerVisible(false);
    setTimerRunning(false);
    setTimerSeconds(300);
    setTimerMode('countdown');
    restoreAllDomChanges();
  }, [live, restoreAllDomChanges]);

  const close = useCallback(() => {
    resetAll();
    setOpen(false);
  }, [resetAll]);

  const applyQuickZoom = useCallback(
    (scale: number) => {
      finishErase();
      if (scale <= 1) {
        setHistory((current) =>
          commitVisual(current, {
            ...current.present,
            strokes: current.present.strokes.length ? [] : current.present.strokes,
            zoom: null,
          }),
        );
        return;
      }
      const center = live.get().cursor ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      setHistory((current) =>
        commitVisual(current, {
          ...current.present,
          strokes: [],
          spotlight: null,
          zoom: {
            scale,
            x: window.innerWidth / 2 - center.x * scale,
            y: window.innerHeight / 2 - center.y * scale,
          },
        }),
      );
    },
    [finishErase, live],
  );

  const runCommand = useCallback(
    (command: RecordingToolsCommand) => {
      switch (command.type) {
        case 'select':
          endGesture();
          setOpen(true);
          setTool(command.tool);
          return;
        case 'color':
          if (
            (HIGHLIGHT_COLORS as readonly string[]).includes(command.color) ||
            /^#[0-9a-fA-F]{6}$/.test(command.color)
          ) {
            setColor(command.color);
          }
          return;
        case 'stroke-width':
          setStrokeWidth(Math.min(40, Math.max(2, command.width)));
          return;
        case 'stroke-style':
          setStrokeStyle(command.style);
          return;
        case 'stamp-char':
          endGesture();
          setActiveStamp(command.stamp);
          setTool('stamp');
          setOpen(true);
          return;
        case 'text-prompt':
          endGesture();
          setCalloutText(command.text);
          setTool('text');
          setOpen(true);
          return;
        case 'zoom-preset':
          setOpen(true);
          applyQuickZoom(command.scale);
          return;
        case 'spotlight-shape':
          setSpotlightShape(command.shape);
          return;
        case 'spotlight-darkness':
          setSpotlightDarkness(Math.min(92, Math.max(30, command.darkness)));
          return;
        case 'toggle-reading-guide':
          setOpen(true);
          setReadingGuide((v) => !v);
          return;
        case 'toggle-crosshair':
          setOpen(true);
          setCrosshair((v) => !v);
          return;
        case 'grid-mode':
          setOpen(true);
          setGridMode(command.grid);
          return;
        case 'safe-frame':
          setOpen(true);
          setSafeFrame(command.frame);
          return;
        case 'toggle-click-ripple':
          setOpen(true);
          setClickRipple((v) => !v);
          return;
        case 'toggle-cursor-halo':
          setOpen(true);
          setCursorHalo((v) => !v);
          return;
        case 'toggle-keystroke-hud':
          setOpen(true);
          setKeystrokeHud((v) => !v);
          return;
        case 'toggle-comet-trail':
          setOpen(true);
          setCometTrail((v) => !v);
          return;
        case 'board-mode':
          setOpen(true);
          setBoardMode((prev) => (prev === command.board ? 'off' : command.board));
          return;
        case 'toggle-lower-third':
          setOpen(true);
          if (command.title !== undefined) setLowerThirdTitle(command.title);
          if (command.subtitle !== undefined) setLowerThirdSub(command.subtitle);
          setLowerThird((v) => !v);
          return;
        case 'toggle-watermark':
          setOpen(true);
          if (command.text !== undefined) setWatermarkText(command.text);
          setWatermark((v) => !v);
          return;
        case 'toggle-complexity-badge':
          setOpen(true);
          if (command.time !== undefined) setComplexityTime(command.time);
          if (command.space !== undefined) setComplexitySpace(command.space);
          setComplexityBadge((v) => !v);
          return;
        case 'toggle-letterbox':
          setOpen(true);
          setLetterbox((v) => !v);
          return;
        case 'toggle-agenda-card':
          setOpen(true);
          if (command.items?.length) {
            setAgendaItems(command.items.map((text) => ({ text, done: false })));
          }
          setAgendaCard((v) => !v);
          return;
        case 'auto-redact-secrets':
          setOpen(true);
          // A remote lights its chip only while something is blurred, so its click
          // means "on" until then; a plain toggle switched protection off unseen
          // once a route change left nothing blurred.
          setAutoRedact(redactedElementsRef.current.length === 0);
          return;
        case 'restore-zapped':
          restoreZappedElements();
          return;
        case 'toggle-design-mode':
          setOpen(true);
          setDesignMode((prev) => {
            const next = !prev;
            try {
              document.designMode = next ? 'on' : 'off';
            } catch {
              // Ignore
            }
            return next;
          });
          return;
        case 'page-filter':
          setOpen(true);
          setPageFilter(command.filter);
          return;
        case 'toggle-freeze-animations':
          setOpen(true);
          setFreezeAnimations((v) => !v);
          return;
        case 'toggle-scroll-lock':
          setOpen(true);
          setScrollLock((v) => !v);
          return;
        case 'toggle-auto-scroll':
          setOpen(true);
          if (command.speed !== undefined) setAutoScrollSpeed(command.speed);
          setAutoScroll((v) => !v);
          return;
        case 'timer-action':
          setOpen(true);
          if (command.seconds !== undefined) {
            setTimerSeconds(command.seconds);
            setTimerMode(command.seconds === 0 ? 'stopwatch' : 'countdown');
          }
          if (command.action === 'toggle') {
            setTimerVisible((v) => !v);
          } else if (command.action === 'start' || command.action === 'preset') {
            setTimerVisible(true);
            setTimerRunning(true);
          } else if (command.action === 'pause') {
            setTimerRunning(false);
          } else if (command.action === 'reset') {
            setTimerRunning(false);
            setTimerSeconds(command.seconds ?? (timerMode === 'stopwatch' ? 0 : 300));
          }
          return;
        case 'save-scene':
          setSavedScenes((prev) => ({ ...prev, [command.slot]: history.present }));
          return;
        case 'load-scene': {
          const saved = savedScenes[command.slot];
          if (saved) {
            setHistory((current) => commitVisual(current, saved));
          }
          return;
        }
        case 'export-svg':
          exportSvgSnapshot();
          return;
        case 'request-snapshot':
          void exportPngSnapshot();
          return;
        case 'custom-color':
          setOpen(true);
          setColor(command.color);
          return;
        case 'vanish-duration':
          setOpen(true);
          setVanishDuration(Math.max(1000, Math.round(command.duration * 1000)));
          return;
        case 'arrow-style':
          setOpen(true);
          setArrowStyle(command.style);
          return;
        case 'loupe-config':
          setOpen(true);
          if (command.factor !== undefined) setLoupeFactor(command.factor);
          if (command.radius !== undefined) setLoupeRadius(command.radius);
          return;
        case 'blur-style':
          setOpen(true);
          setBlurStyle(command.style);
          return;
        case 'highlight-blend':
          setOpen(true);
          setHighlightBlend(command.mode);
          return;
        case 'callout-style':
          setOpen(true);
          if (command.size !== undefined) setCalloutSize(command.size);
          if (command.theme !== undefined) setCalloutTheme(command.theme);
          return;
        case 'toggle-spotlight-pulse':
          setOpen(true);
          setSpotlightPulse((p) => !p);
          return;
        case 'trigger-count-in':
          setOpen(true);
          triggerCountIn(command.seconds ?? 3);
          return;
        case 'letterbox-ratio':
          setOpen(true);
          setLetterboxRatio(command.ratio);
          setLetterbox(true);
          return;
        case 'set-lower-third':
          setOpen(true);
          setLowerThirdTitle(command.title);
          if (command.subtitle !== undefined) setLowerThirdSub(command.subtitle);
          setLowerThird(true);
          return;
        case 'set-watermark':
          setOpen(true);
          setWatermarkText(command.text);
          setWatermark(true);
          return;
        case 'dock-position':
          setDockPosition(command.position);
          return;
        case 'undo':
          undo();
          return;
        case 'redo':
          redo();
          return;
        case 'clear':
          clear();
          return;
        case 'reset-all':
          resetAll();
          return;
        case 'focus-rect': {
          finishErase();
          setOpen(true);
          const pad = 8;
          const rect = {
            x: command.rect.x - pad,
            y: command.rect.y - pad,
            width: command.rect.width + pad * 2,
            height: command.rect.height + pad * 2,
          };
          if (command.mode === 'spotlight') {
            setHistory((current) => commitVisual(current, { ...current.present, spotlight: rect }));
          } else if (command.mode === 'blur') {
            setHistory((current) =>
              commitVisual(current, {
                ...current.present,
                blurs: [...current.present.blurs, rect],
              }),
            );
          } else if (command.mode === 'frame') {
            const shape: ShapeItem = {
              id: nextStrokeId.current++,
              kind: 'rect',
              start: { x: rect.x, y: rect.y },
              end: { x: rect.x + rect.width, y: rect.y + rect.height },
              color,
              width: Math.max(3, Math.round(strokeWidth * 0.35)),
              style: strokeStyle,
            };
            setHistory((current) =>
              commitVisual(current, {
                ...current.present,
                shapes: [...current.present.shapes, shape],
              }),
            );
          } else {
            // The element's rect is in screen space; undo the current zoom to find it on the page.
            const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
            const previousScale = zoom?.scale ?? 1;
            const originalX = (center.x - (zoom?.x ?? 0)) / previousScale;
            const originalY = (center.y - (zoom?.y ?? 0)) / previousScale;
            const fit = Math.min(window.innerWidth / rect.width, window.innerHeight / rect.height);
            const scale = Math.min(3, Math.max(1.25, previousScale * fit * 0.8));
            setHistory((current) =>
              commitVisual(current, {
                ...EMPTY_VISUAL,
                zoom: {
                  scale,
                  x: window.innerWidth / 2 - originalX * scale,
                  y: window.innerHeight / 2 - originalY * scale,
                },
              }),
            );
          }
          return;
        }
        case 'zap-point': {
          setOpen(true);
          const target = document
            .elementsFromPoint(command.x, command.y)
            .find(
              (element): element is HTMLElement =>
                element instanceof HTMLElement &&
                !element.closest('.recording-tools-root, #linearbits-cross-site-tools') &&
                element !== document.body &&
                element !== document.documentElement,
            );
          if (!target) return;
          zappedElementsRef.current.push({ el: target, prevDisplay: target.style.display });
          target.style.display = 'none';
          setZappedCount(zappedElementsRef.current.length);
          return;
        }
        case 'reset-zoom':
          finishErase();
          setHistory((current) =>
            commitVisual(current, {
              ...current.present,
              strokes: current.present.strokes.length ? [] : current.present.strokes,
              zoom: null,
            }),
          );
          return;
        case 'close':
          close();
      }
    },
    [
      applyQuickZoom,
      clear,
      close,
      endGesture,
      exportPngSnapshot,
      exportSvgSnapshot,
      finishErase,
      history.present,
      redo,
      resetAll,
      restoreZappedElements,
      savedScenes,
      timerMode,
      triggerCountIn,
      undo,
      color,
      strokeStyle,
      strokeWidth,
      zoom,
    ],
  );

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      setHudVisible(true);
    };
    const onCommand = (event: Event) =>
      runCommand((event as CustomEvent<RecordingToolsCommand>).detail);
    window.addEventListener('linearbits:recording-tools-open', onOpen);
    window.addEventListener(RECORDING_TOOLS_COMMAND_EVENT, onCommand);
    return () => {
      window.removeEventListener('linearbits:recording-tools-open', onOpen);
      window.removeEventListener(RECORDING_TOOLS_COMMAND_EVENT, onCommand);
    };
  }, [runCommand]);

  useEffect(() => subscribeRecordingToolsRemote(setRemote), []);

  useEffect(() => {
    // The remote closed (teleprompter shut): leave the page clean rather than strand marks.
    if (wasRemote.current && !remote) close();
    wasRemote.current = remote;
  }, [close, remote]);

  useEffect(() => {
    publishRecordingToolsState({
      open,
      tool,
      color,
      marks: totalMarks,
      zoomScale: zoom?.scale ?? null,
      spotlight: Boolean(spotlight),
      canUndo: history.past.length > 0 || Boolean(eraseBefore.current),
      canRedo: history.future.length > 0,
      strokeWidth,
      strokeStyle,
      activeStamp,
      spotlightShape,
      boardMode,
      gridMode,
      safeFrame,
      readingGuide,
      crosshair,
      clickRipple,
      cursorHalo,
      keystrokeHud,
      cometTrail,
      lowerThird,
      watermark,
      complexityBadge,
      letterbox,
      agendaCard,
      autoRedactedCount,
      zappedCount,
      designMode,
      pageFilter,
      freezeAnimations,
      scrollLock,
      autoScroll,
      timerVisible,
      timerRunning,
      timerSeconds,
      savedSlots: Object.keys(savedScenes).map(Number),
      dockPosition,
      vanishDuration: Math.round(vanishDuration / 1000),
      arrowStyle,
      loupeFactor,
      loupeRadius,
      blurStyle,
      highlightBlend,
      calloutSize,
      calloutTheme,
      spotlightPulse,
      letterboxRatio,
      lowerThirdTitle,
      lowerThirdSubtitle: lowerThirdSub,
      watermarkText,
      countInActive: countInSeconds !== null,
    });
  }, [
    activeStamp,
    agendaCard,
    arrowStyle,
    autoRedactedCount,
    autoScroll,
    blurStyle,
    boardMode,
    calloutSize,
    calloutTheme,
    clickRipple,
    color,
    cometTrail,
    complexityBadge,
    countInSeconds,
    crosshair,
    cursorHalo,
    designMode,
    dockPosition,
    freezeAnimations,
    gridMode,
    highlightBlend,
    history,
    keystrokeHud,
    letterbox,
    letterboxRatio,
    loupeFactor,
    loupeRadius,
    lowerThird,
    lowerThirdSub,
    lowerThirdTitle,
    open,
    pageFilter,
    readingGuide,
    safeFrame,
    savedScenes,
    scrollLock,
    spotlight,
    spotlightPulse,
    spotlightShape,
    strokeStyle,
    strokeWidth,
    timerRunning,
    timerSeconds,
    timerVisible,
    tool,
    totalMarks,
    vanishDuration,
    watermark,
    watermarkText,
    zappedCount,
    zoom,
  ]);

  useEffect(
    () => () => {
      window.clearTimeout(countInTimer.current);
      for (const item of zappedElementsRef.current) {
        item.el.style.display = item.prevDisplay;
      }
      zappedElementsRef.current = [];
      for (const item of redactedElementsRef.current) {
        item.el.style.filter = item.prevFilter;
      }
      redactedElementsRef.current = [];
      if (typeof document !== 'undefined') {
        try {
          document.designMode = 'off';
        } catch {
          // Ignore in restricted frames
        }
        delete document.documentElement.dataset.linearbitsRecordingFilter;
        delete document.documentElement.dataset.linearbitsFreezeAnimations;
      }
      publishRecordingToolsState(null);
    },
    [],
  );

  // Expire vanishing ink strokes
  useEffect(() => {
    if (vanishingStrokes.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      // Unchanged when nothing expired, so the overlay does not re-render five times a second.
      setVanishingStrokes((prev) =>
        prev.some((s) => s.expiresAt <= now) ? prev.filter((s) => s.expiresAt > now) : prev,
      );
    }, 200);
    return () => window.clearInterval(timer);
  }, [vanishingStrokes.length]);

  // Presenter timer tick
  useEffect(() => {
    if (!timerRunning || !timerVisible) return;
    const timer = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (timerMode === 'stopwatch') return prev + 1;
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning, timerVisible, timerMode]);

  // Page filter, freeze animations, scroll lock, and auto-scroll creeper
  useEffect(() => {
    const target = zoomTarget ?? document.getElementById('root') ?? document.body;
    if (!target) return;
    const isTransparent = (color: string) =>
      !color || color === 'transparent' || /,\s*0(?:\.0+)?\)$/.test(color);
    const filterMap: Record<RecordingPageFilter, string> = {
      none: '',
      grayscale: 'grayscale(1)',
      contrast: 'contrast(1.35) saturate(1.2)',
      invert: 'invert(1) hue-rotate(180deg)',
      sepia: 'sepia(0.75)',
    };
    const prevFilter = target.style.filter;
    const prevBackground = target.style.backgroundColor;
    if (open && pageFilter !== 'none') {
      if (target === document.body && isTransparent(getComputedStyle(target).backgroundColor)) {
        const rootBackground = getComputedStyle(document.documentElement).backgroundColor;
        target.style.backgroundColor = isTransparent(rootBackground) ? '#fff' : rootBackground;
      }
      target.style.filter = filterMap[pageFilter];
    }
    return () => {
      target.style.filter = prevFilter;
      target.style.backgroundColor = prevBackground;
    };
  }, [open, pageFilter, zoomTarget]);

  const lockBodyOverflow = (open && scrollLock) || Boolean(zoom);
  useEffect(() => {
    if (!lockBodyOverflow) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lockBodyOverflow]);

  useEffect(() => {
    if (!open || !autoScroll) return;
    const timer = window.setInterval(() => {
      window.scrollBy({ top: autoScrollSpeed, behavior: 'instant' as ScrollBehavior });
    }, 32);
    return () => window.clearInterval(timer);
  }, [open, autoScroll, autoScrollSpeed]);

  // Click ripple listener
  useEffect(() => {
    if (!open || !clickRipple) return;
    const onDown = (event: PointerEvent) => {
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-8), { id, x: event.clientX, y: event.clientY }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 650);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open, clickRipple]);

  // Keystroke visualizer HUD
  useEffect(() => {
    if (!open || !keystrokeHud) return;
    const onKey = (event: KeyboardEvent) => {
      if (['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) return;
      const parts: string[] = [];
      if (event.metaKey) parts.push('⌘');
      if (event.ctrlKey) parts.push('Ctrl');
      if (event.altKey) parts.push('Alt');
      if (event.shiftKey) parts.push('⇧');
      const label =
        event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
      if (parts.length > 0 || event.key.length > 1) {
        const combo = [...parts, label].join(' + ');
        setPressedKeys((prev) => [...prev.slice(-3), combo]);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, keystrokeHud]);

  useEffect(() => {
    if (pressedKeys.length === 0) return;
    const timer = window.setTimeout(() => {
      setPressedKeys((prev) => prev.slice(1));
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [pressedKeys]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // With a capture dock attached the page keeps its own keys in Interact; while a drawing
      // tool is active the page itself speaks the dock's keyboard (tool letters, 1–8 ink,
      // ⌘Z / ⇧⌘Z), so a creator never has to leave the page mid-take.
      const drawingWithRemote = remote && tool !== 'pointer';
      if (
        open &&
        (!remote || drawingWithRemote) &&
        !isEditable(event) &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey
      ) {
        const key = event.key.toLowerCase();
        if (key === 'z' || key === 'y') {
          const hasAction =
            key === 'y' || event.shiftKey
              ? history.future.length > 0
              : history.past.length > 0 || Boolean(eraseBefore.current);
          if (!hasAction) return;
          event.preventDefault();
          if (key === 'y' || event.shiftKey) redo();
          else undo();
          return;
        }
      }
      if (event.altKey && event.shiftKey && !event.metaKey && !event.ctrlKey) {
        const key = shortcutKeyFromEvent(event);
        if (key === 'r') {
          if (remote) return;
          event.preventDefault();
          setOpen(true);
          setHudVisible((visible) => (open ? !visible : true));
          return;
        }
        const command = recordingShortcutCommand(key);
        if (command && !isEditable(event) && (command.type === 'select' || open)) {
          event.preventDefault();
          runCommand(command);
          return;
        }
      }
      if (
        drawingWithRemote &&
        open &&
        !isEditable(event) &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.repeat
      ) {
        const key = shortcutKeyFromEvent(event);
        const ink = /^[1-8]$/.test(event.key) ? HIGHLIGHT_COLORS[Number(event.key) - 1] : null;
        const command: RecordingToolsCommand | null = ink
          ? { type: 'color', color: ink }
          : event.shiftKey
            ? null
            : recordingShortcutCommand(key);
        if (command && command.type !== 'board-mode') {
          event.preventDefault();
          event.stopImmediatePropagation();
          runCommand(command);
          return;
        }
      }
      if (event.key !== 'Escape' || !open || isEditable(event)) return;
      // While a remote (the capture dock) owns the controls, Escape on the recorded page only
      // drops back to Interact; it never clears marks or closes, and in Interact it belongs to
      // the page (closing a site dialog must not wipe the take).
      if (remote) {
        if (tool === 'pointer') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        // Through `select`, which ends a stroke in progress: the capture surface
        // unmounts before its pointerup, which would leave the pen wedged.
        runCommand({ type: 'select', tool: 'pointer' });
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (tool !== 'pointer') runCommand({ type: 'select', tool: 'pointer' });
      else if (boardMode !== 'off') setBoardMode('off');
      else if (zoom || spotlight) {
        clear();
      } else if (!hudVisible) setHudVisible(true);
      else close();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    boardMode,
    clear,
    close,
    history.future.length,
    history.past.length,
    hudVisible,
    open,
    redo,
    remote,
    runCommand,
    spotlight,
    tool,
    undo,
    zoom,
  ]);

  // Cursor tracker for Laser, Loupe, Reading Guide, Crosshair, Cursor Halo, Comet Trail, and DOM Inspector
  useEffect(() => {
    const needsPointerTrack =
      open &&
      (tool === 'laser' ||
        tool === 'loupe' ||
        tool === 'dom-snap' ||
        readingGuide ||
        crosshair ||
        cursorHalo ||
        cometTrail);
    if (!needsPointerTrack) return;
    const onMove = (event: PointerEvent) => {
      const target = event.target;
      const overHud =
        target instanceof Element &&
        Boolean(target.closest('.recording-tools-hud, [data-recording-tools-ignore]'));
      const pt = overHud ? null : { x: event.clientX, y: event.clientY };
      // Into the live store, not root state: only the live layers re-render per move.
      const patch: Partial<LiveGesture> = { cursor: pt };
      if (tool === 'laser') patch.laser = pt;
      if (cometTrail && pt) patch.comet = [...live.get().comet.slice(-14), pt];
      if (tool === 'dom-snap' && pt && target instanceof HTMLElement && !overHud) {
        const r = target.getBoundingClientRect();
        const tag = target.tagName.toLowerCase();
        const cls =
          typeof target.className === 'string' && target.className.trim()
            ? `.${target.className.trim().split(/\s+/)[0]}`
            : '';
        patch.domHover = {
          rect: { x: r.left, y: r.top, width: r.width, height: r.height },
          label: `${tag}${cls} · ${Math.round(r.width)}×${Math.round(r.height)}`,
        };
      } else if (tool !== 'dom-snap') {
        patch.domHover = null;
      }
      live.set(patch);
    };
    const onLeave = () => live.set({ laser: null, cursor: null, domHover: null });
    window.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [open, tool, readingGuide, crosshair, cursorHalo, cometTrail, live]);

  // DOM Element Zapper click handler
  useEffect(() => {
    if (!open || tool !== 'zap') return;
    const onZapClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (
        target.closest('.recording-tools-root, #linearbits-cross-site-tools') ||
        target === document.body ||
        target === document.documentElement
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      zappedElementsRef.current.push({ el: target, prevDisplay: target.style.display });
      target.style.display = 'none';
      setZappedCount(zappedElementsRef.current.length);
    };
    window.addEventListener('click', onZapClick, true);
    return () => window.removeEventListener('click', onZapClick, true);
  }, [open, tool]);

  useEffect(() => {
    const root = zoomTarget ?? document.getElementById('root');
    if (!root) return;
    if (zoom) {
      if (!rootStyle.current) {
        rootStyle.current = {
          transform: root.style.transform,
          transformOrigin: root.style.transformOrigin,
          transition: root.style.transition,
        };
      }
      root.style.transformOrigin = 'top left';
      root.style.transition = 'transform 180ms ease-out';
      root.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
    } else if (rootStyle.current) {
      root.style.transform = rootStyle.current.transform;
      root.style.transformOrigin = rootStyle.current.transformOrigin;
      root.style.transition = rootStyle.current.transition;
      rootStyle.current = null;
    }
    return () => {
      if (!rootStyle.current) return;
      root.style.transform = rootStyle.current.transform;
      root.style.transformOrigin = rootStyle.current.transformOrigin;
      root.style.transition = rootStyle.current.transition;
      rootStyle.current = null;
    };
  }, [zoom, zoomTarget]);

  useEffect(() => {
    const resetOnResize = () => {
      eraseBefore.current = null;
      activePointerId.current = null;
      setHistory({ past: [], present: EMPTY_VISUAL, future: [] });
    };
    window.addEventListener('resize', resetOnResize);
    return () => window.removeEventListener('resize', resetOnResize);
  }, []);

  const eraseAt = (point: Point) => {
    setHistory((current) => {
      const remainingStrokes = current.present.strokes.filter(
        (stroke) => !strokeContains(stroke, point),
      );
      const remainingShapes = current.present.shapes.filter(
        (shape) => !shapeContains(shape, point),
      );
      const remainingBadges = current.present.badges.filter(
        (badge) => !badgeContains(badge, point),
      );
      const remainingBlurs = current.present.blurs.filter((rect) => !rectContains(rect, point));
      if (
        remainingStrokes.length === current.present.strokes.length &&
        remainingShapes.length === current.present.shapes.length &&
        remainingBadges.length === current.present.badges.length &&
        remainingBlurs.length === current.present.blurs.length
      ) {
        return current;
      }
      return {
        ...current,
        present: {
          ...current.present,
          strokes: remainingStrokes,
          shapes: remainingShapes,
          badges: remainingBadges,
          blurs: remainingBlurs,
        },
      };
    });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || activePointerId.current !== null) return;
    const point = { x: event.clientX, y: event.clientY };

    if (tool === 'step') {
      const id = nextStrokeId.current++;
      // Numbered from the steps on screen, so an undo, Clear then undo, or a
      // recalled scene carries on from the right number.
      setHistory((current) => {
        const step =
          current.present.badges.reduce(
            (highest, badge) =>
              badge.kind === 'step' ? Math.max(highest, badge.step ?? 0) : highest,
            0,
          ) + 1;
        const badge: BadgeItem = {
          id,
          kind: 'step',
          x: point.x,
          y: point.y,
          label: CIRCLED_NUMBERS[(step - 1) % CIRCLED_NUMBERS.length] ?? String(step),
          step,
          color,
        };
        return commitVisual(current, {
          ...current.present,
          badges: [...current.present.badges, badge],
        });
      });
      return;
    }

    if (tool === 'stamp') {
      const badge: BadgeItem = {
        id: nextStrokeId.current++,
        kind: 'stamp',
        x: point.x,
        y: point.y,
        label: activeStamp,
        color,
      };
      setHistory((current) =>
        commitVisual(current, {
          ...current.present,
          badges: [...current.present.badges, badge],
        }),
      );
      return;
    }

    if (tool === 'text') {
      const label = calloutText.trim() || 'Note';
      const badge: BadgeItem = {
        id: nextStrokeId.current++,
        kind: 'text',
        x: point.x,
        y: point.y,
        label,
        color,
        size: calloutSize,
        theme: calloutTheme,
      };
      setHistory((current) =>
        commitVisual(current, {
          ...current.present,
          badges: [...current.present.badges, badge],
        }),
      );
      return;
    }

    activePointerId.current = event.pointerId;
    if (tool === 'highlight' || tool === 'pen' || tool === 'vanish') {
      live.set({
        draft: {
          id: nextStrokeId.current++,
          points: [point],
          color,
          width: tool === 'pen' ? Math.max(4, Math.round(strokeWidth * 0.45)) : strokeWidth,
          style: strokeStyle,
          isPen: tool === 'pen',
        },
      });
    } else if (tool === 'erase') {
      eraseBefore.current = history.present;
      eraseAt(point);
    } else {
      live.set({ start: point, end: point });
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.buttons || event.pointerId !== activePointerId.current) return;
    const point = { x: event.clientX, y: event.clientY };
    if (tool === 'highlight' || tool === 'pen' || tool === 'vanish') {
      const current = live.get().draft;
      if (!current || current.points.length >= 2000) return;
      const previous = current.points.at(-1)!;
      if (Math.hypot(point.x - previous.x, point.y - previous.y) < 2) return;
      live.set({ draft: { ...current, points: [...current.points, point] } });
    } else if (tool === 'erase' && eraseBefore.current) eraseAt(point);
    else if (live.get().start) live.set({ end: point });
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== activePointerId.current) return;
    activePointerId.current = null;
    const point = { x: event.clientX, y: event.clientY };
    const { draft, start } = live.get();
    if (tool === 'erase') {
      eraseAt(point);
      finishErase();
      return;
    }
    if (tool === 'vanish') {
      if (draft) {
        const finalStroke = {
          ...draft,
          points: [...draft.points, point],
          expiresAt: Date.now() + vanishDuration,
        };
        setVanishingStrokes((prev) => [...prev, finalStroke]);
      }
      live.set({ draft: null });
      return;
    }
    if (tool === 'highlight' || tool === 'pen') {
      if (draft)
        setHistory((current) =>
          commitVisual(current, {
            ...current.present,
            strokes: [...current.present.strokes, { ...draft, points: [...draft.points, point] }],
          }),
        );
      live.set({ draft: null });
      return;
    }
    if (
      start &&
      (tool === 'arrow' ||
        tool === 'rect' ||
        tool === 'ellipse' ||
        tool === 'line' ||
        tool === 'measure')
    ) {
      const shape: ShapeItem = {
        id: nextStrokeId.current++,
        kind: tool,
        start,
        end: point,
        color,
        width: Math.max(3, Math.round(strokeWidth * 0.35)),
        style: strokeStyle,
        ...(tool === 'arrow' ? { arrowStyle } : {}),
      };
      setHistory((current) =>
        commitVisual(current, {
          ...current.present,
          shapes: [...current.present.shapes, shape],
        }),
      );
      live.set({ start: null, end: null });
      return;
    }
    if (start && tool === 'blur') {
      let rect = rectBetween(start, point);
      if (rect.width < 18 || rect.height < 18) {
        rect = { x: point.x - 90, y: point.y - 24, width: 180, height: 48 };
      }
      setHistory((current) =>
        commitVisual(current, {
          ...current.present,
          blurs: [...current.present.blurs, rect],
        }),
      );
      live.set({ start: null, end: null });
      return;
    }
    if (!start || (tool !== 'zoom' && tool !== 'spotlight')) return;
    let rect = rectBetween(start, point);
    if (rect.width < 24 || rect.height < 24) {
      rect = { x: point.x - 150, y: point.y - 100, width: 300, height: 200 };
    }
    if (tool === 'spotlight')
      setHistory((current) => commitVisual(current, { ...current.present, spotlight: rect }));
    else {
      const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      const previousScale = zoom?.scale ?? 1;
      const originalX = (center.x - (zoom?.x ?? 0)) / previousScale;
      const originalY = (center.y - (zoom?.y ?? 0)) / previousScale;
      const fit = Math.min(window.innerWidth / rect.width, window.innerHeight / rect.height);
      const scale = Math.min(3, Math.max(1.25, previousScale * fit * 0.8));
      setHistory((current) =>
        commitVisual(current, {
          ...EMPTY_VISUAL,
          zoom: {
            scale,
            x: window.innerWidth / 2 - originalX * scale,
            y: window.innerHeight / 2 - originalY * scale,
          },
        }),
      );
    }
    live.set({ start: null, end: null });
    setTool('pointer');
  };

  const capturing =
    open &&
    [
      'highlight',
      'pen',
      'vanish',
      'arrow',
      'rect',
      'ellipse',
      'line',
      'measure',
      'step',
      'text',
      'stamp',
      'erase',
      'zoom',
      'spotlight',
      'blur',
    ].includes(tool);

  const hasInkElements =
    strokes.length + vanishingStrokes.length + shapes.length + badges.length > 0;

  return createPortal(
    <div className={`recording-tools-root dock-${dockPosition}`} data-testid="recording-tools-root">
      {open ? (
        <RecordingStageOverlays
          live={live}
          tool={tool}
          color={color}
          strokeWidth={strokeWidth}
          strokeStyle={strokeStyle}
          arrowStyle={arrowStyle}
          highlightBlend={highlightBlend}
          boardMode={boardMode}
          gridMode={gridMode}
          safeFrame={safeFrame}
          letterbox={letterbox}
          letterboxRatio={letterboxRatio}
          blurs={blurs}
          blurStyle={blurStyle}
          spotlight={spotlight}
          spotlightShape={spotlightShape}
          spotlightPulse={spotlightPulse}
          spotlightDarkness={spotlightDarkness}
          readingGuide={readingGuide}
          crosshair={crosshair}
          loupeFactor={loupeFactor}
          loupeRadius={loupeRadius}
          countInSeconds={countInSeconds}
          hasInkElements={hasInkElements}
          strokes={strokes}
          vanishingStrokes={vanishingStrokes}
          shapes={shapes}
          badges={badges}
          cursorHalo={cursorHalo}
          cometTrail={cometTrail}
          ripples={ripples}
          lowerThird={lowerThird}
          lowerThirdTitle={lowerThirdTitle}
          lowerThirdSub={lowerThirdSub}
          complexityBadge={complexityBadge}
          complexityTime={complexityTime}
          complexitySpace={complexitySpace}
          watermark={watermark}
          watermarkText={watermarkText}
          timerVisible={timerVisible}
          timerSeconds={timerSeconds}
          timerRunning={timerRunning}
          setTimerRunning={setTimerRunning}
          timerMode={timerMode}
          setTimerSeconds={setTimerSeconds}
          agendaCard={agendaCard}
          setAgendaCard={setAgendaCard}
          agendaItems={agendaItems}
          setAgendaItems={setAgendaItems}
          keystrokeHud={keystrokeHud}
          pressedKeys={pressedKeys}
        />
      ) : null}

      {/* 12. Pointer Capture Surface */}
      {capturing ? (
        <div
          className={`recording-tools-capture is-${tool}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(event) => {
            if (event.pointerId !== activePointerId.current) return;
            activePointerId.current = null;
            const before = eraseBefore.current;
            eraseBefore.current = null;
            if (before) setHistory((current) => ({ ...current, present: before }));
            live.set({ draft: null, start: null, end: null });
          }}
          data-testid="recording-capture"
          aria-label={`${tool} canvas`}
        />
      ) : null}
      {capturing ? <LiveSelection store={live} tool={tool} /> : null}

      {/* 13. On-Page Compact Studio Tools Panel (Hidden when controlled by a remote prompter) */}
      {remote ? null : !open ? (
        showLauncher ? (
          <button
            type="button"
            className="recording-tools-launcher recording-tools-hud"
            onClick={() => setOpen(true)}
            aria-label="Open recording tools"
            title="Recording tools · Alt+Shift+R"
          >
            <Video size={17} />
            <span>Record tools</span>
          </button>
        ) : null
      ) : hudVisible ? (
        <div
          className={`recording-tools-panel recording-tools-hud ${compactHud ? 'is-compact-pill' : ''}`}
          role="toolbar"
          aria-label="Recording tools"
        >
          <div className="recording-tools-panel-heading">
            <span className="recording-tools-live-dot" />
            <strong>Recording tools</strong>
            <span className="recording-tools-badge-chip">50+ Studio Suite</span>
            {zoom ? (
              <span className="recording-tools-zoom-label">{Math.round(zoom.scale * 100)}%</span>
            ) : null}
            <button
              type="button"
              onClick={() => setCompactHud((v) => !v)}
              aria-label={compactHud ? 'Expand tools deck' : 'Compact mini-pill mode'}
              title={compactHud ? 'Expand 5-tab Studio Deck' : 'Collapse to compact mini-pill'}
            >
              {compactHud ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setHudVisible(false)}
              aria-label="Hide recording controls"
              title="Hide controls · Alt+Shift+R"
            >
              <EyeOff size={16} />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Close recording tools"
              title="Close and clear"
            >
              <X size={16} />
            </button>
          </div>

          {/* Primary 6-Tool Quick Strip (Always visible) */}
          <div className="recording-tools-actions">
            {(
              [
                ['pointer', MousePointer2, 'Interact'],
                ['laser', CircleDot, 'Laser'],
                ['highlight', Highlighter, 'Highlight'],
                ['erase', Eraser, 'Erase'],
                ['zoom', ZoomIn, 'Zoom region'],
                ['spotlight', Focus, 'Spotlight'],
              ] as const
            ).map(([name, Icon, label]) => (
              <button
                key={name}
                type="button"
                className={tool === name ? 'is-active' : ''}
                onClick={() => runCommand({ type: 'select', tool: name })}
                aria-label={label}
                aria-pressed={tool === name}
                title={`${label}${{ laser: ' · Alt+Shift+L', highlight: ' · Alt+Shift+H', erase: ' · Alt+Shift+E', zoom: ' · Alt+Shift+Z', spotlight: ' · Alt+Shift+S', pointer: '' }[name]}`}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* 5-Category Studio Deck (Hidden when collapsed to compact mini-pill) */}
          {!compactHud ? (
            <RecordingDeckTabs
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              tool={tool}
              strokeWidth={strokeWidth}
              setStrokeWidth={setStrokeWidth}
              strokeStyle={strokeStyle}
              setStrokeStyle={setStrokeStyle}
              activeStamp={activeStamp}
              calloutText={calloutText}
              setCalloutText={setCalloutText}
              readingGuide={readingGuide}
              setReadingGuide={setReadingGuide}
              crosshair={crosshair}
              setCrosshair={setCrosshair}
              clickRipple={clickRipple}
              setClickRipple={setClickRipple}
              cursorHalo={cursorHalo}
              setCursorHalo={setCursorHalo}
              keystrokeHud={keystrokeHud}
              setKeystrokeHud={setKeystrokeHud}
              cometTrail={cometTrail}
              setCometTrail={setCometTrail}
              zoom={zoom}
              applyQuickZoom={applyQuickZoom}
              gridMode={gridMode}
              setGridMode={setGridMode}
              safeFrame={safeFrame}
              setSafeFrame={setSafeFrame}
              spotlightShape={spotlightShape}
              setSpotlightShape={setSpotlightShape}
              autoRedact={autoRedact}
              toggleAutoRedactSecrets={toggleAutoRedactSecrets}
              autoRedactedCount={autoRedactedCount}
              zappedCount={zappedCount}
              restoreZappedElements={restoreZappedElements}
              designMode={designMode}
              scrollLock={scrollLock}
              setScrollLock={setScrollLock}
              autoScroll={autoScroll}
              setAutoScroll={setAutoScroll}
              pageFilter={pageFilter}
              setPageFilter={setPageFilter}
              boardMode={boardMode}
              setBoardMode={setBoardMode}
              lowerThird={lowerThird}
              setLowerThird={setLowerThird}
              complexityBadge={complexityBadge}
              setComplexityBadge={setComplexityBadge}
              watermark={watermark}
              setWatermark={setWatermark}
              letterbox={letterbox}
              setLetterbox={setLetterbox}
              agendaCard={agendaCard}
              setAgendaCard={setAgendaCard}
              lowerThirdTitle={lowerThirdTitle}
              setLowerThirdTitle={setLowerThirdTitle}
              complexityTime={complexityTime}
              setComplexityTime={setComplexityTime}
              complexitySpace={complexitySpace}
              setComplexitySpace={setComplexitySpace}
              timerVisible={timerVisible}
              setTimerVisible={setTimerVisible}
              savedScenes={savedScenes}
              exportSvgSnapshot={exportSvgSnapshot}
              dockPosition={dockPosition}
              setDockPosition={setDockPosition}
              runCommand={runCommand}
            />
          ) : null}

          <div className="recording-tools-options">
            <div className="recording-tools-colors" role="group" aria-label="Highlight color">
              {HIGHLIGHT_COLORS.map((option, index) => (
                <button
                  key={option}
                  type="button"
                  className={color === option ? 'is-active' : ''}
                  style={{ '--mark-color': option } as CSSProperties}
                  onClick={() => setColor(option)}
                  aria-label={`${HIGHLIGHT_COLOR_NAMES[index]} highlight`}
                  aria-pressed={color === option}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={undo}
              disabled={history.past.length === 0}
              title="Undo last action · Ctrl/⌘+Z or Alt+Shift+U"
              aria-label="Undo last action"
            >
              <Undo2 size={15} /> Undo
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={history.future.length === 0}
              title="Redo last action · Ctrl/⌘+Shift+Z or Alt+Shift+Y"
              aria-label="Redo last action"
            >
              <Redo2 size={15} /> Redo
            </button>
            {zoom ? (
              <button
                type="button"
                onClick={() => runCommand({ type: 'reset-zoom' })}
                aria-label="Reset zoom"
              >
                <ZoomOut size={15} /> Reset zoom
              </button>
            ) : null}
            <button
              type="button"
              onClick={clear}
              disabled={totalMarks === 0 && !spotlight && !zoom}
              title="Clear highlights, spotlight, and zoom"
              aria-label="Clear recording marks"
            >
              <Scan size={15} /> Clear
            </button>
          </div>
          {!compactHud ? (
            <p className="recording-tools-hint">
              Drag to mark or frame. Ctrl/⌘+Z undoes; Ctrl/⌘+Shift+Z redoes; Alt+Shift+R hides
              controls; Esc exits a tool.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>,
    portalTarget ?? document.body,
  );
}
