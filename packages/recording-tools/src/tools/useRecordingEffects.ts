import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  HIGHLIGHT_COLORS,
  recordingShortcutCommand,
  shortcutKeyFromEvent,
  type RecordingBoardMode,
  type RecordingPageFilter,
  type RecordingToolsCommand,
} from '../useRecordingToolsRemote';
import type { LiveGesture, LiveStore } from './liveStore';
import { EMPTY_VISUAL, isEditable, type Stroke, type VisualHistory } from './recordingTypes';
import {
  useRecordingDomObservers,
  type RecordingDomObserverArgs,
} from './useRecordingDomObservers';

interface UseRecordingEffectsArgs extends RecordingDomObserverArgs {
  hudVisible: boolean;
  autoScrollSpeed: number;
  timerMode: 'countdown' | 'stopwatch';
  vanishingStrokes: Array<Stroke & { expiresAt: number }>;
  pressedKeys: string[];
  zoomTarget?: HTMLElement | undefined;
  live: LiveStore;
  activePointerId: MutableRefObject<number | null>;
  rootStyle: MutableRefObject<{
    transform: string;
    transformOrigin: string;
    transition: string;
  } | null>;
  setZappedCount: Dispatch<SetStateAction<number>>;
  setBoardMode: Dispatch<SetStateAction<RecordingBoardMode>>;
  setVanishingStrokes: Dispatch<SetStateAction<Array<Stroke & { expiresAt: number }>>>;
  setRipples: Dispatch<SetStateAction<Array<{ id: number; x: number; y: number }>>>;
  setPressedKeys: Dispatch<SetStateAction<string[]>>;
  setTimerSeconds: Dispatch<SetStateAction<number>>;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  setHistory: Dispatch<SetStateAction<VisualHistory>>;
  undo: () => void;
  redo: () => void;
  clear: () => void;
}

/** Wires recording overlay DOM observers, timers, global hotkeys, pointer FX, and viewport zoom. */
export function useRecordingEffects(args: UseRecordingEffectsArgs) {
  useRecordingDomObservers(args);

  const {
    open,
    hudVisible,
    remote,
    tool,
    readingGuide,
    crosshair,
    cursorHalo,
    clickRipple,
    keystrokeHud,
    cometTrail,
    boardMode,
    pageFilter,
    scrollLock,
    autoScroll,
    autoScrollSpeed,
    timerVisible,
    timerRunning,
    timerMode,
    history,
    vanishingStrokes,
    pressedKeys,
    zoomTarget,
    live,
    eraseBefore,
    activePointerId,
    zappedElementsRef,
    rootStyle,
    setOpen,
    setHudVisible,
    setZappedCount,
    setBoardMode,
    setVanishingStrokes,
    setRipples,
    setPressedKeys,
    setTimerSeconds,
    setTimerRunning,
    setHistory,
    runCommand,
    undo,
    redo,
    clear,
    close,
  } = args;

  const { spotlight, zoom } = history.present;

  // Expire vanishing ink strokes
  useEffect(() => {
    if (vanishingStrokes.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setVanishingStrokes((prev) =>
        prev.some((s) => s.expiresAt <= now) ? prev.filter((s) => s.expiresAt > now) : prev,
      );
    }, 200);
    return () => window.clearInterval(timer);
  }, [setVanishingStrokes, vanishingStrokes.length]);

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
  }, [setTimerRunning, setTimerSeconds, timerMode, timerRunning, timerVisible]);

  // Page filter
  useEffect(() => {
    const target = zoomTarget ?? document.getElementById('root') ?? document.body;
    if (!target) return;
    const isTransparent = (value: string) =>
      !value || value === 'transparent' || /,\s*0(?:\.0+)?\)$/.test(value);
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
  }, [open, clickRipple, setRipples]);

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
  }, [open, keystrokeHud, setPressedKeys]);

  useEffect(() => {
    if (pressedKeys.length === 0) return;
    const timer = window.setTimeout(() => {
      setPressedKeys((prev) => prev.slice(1));
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [pressedKeys, setPressedKeys]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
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
      if (remote) {
        if (tool === 'pointer') return;
        event.preventDefault();
        event.stopImmediatePropagation();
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
    eraseBefore,
    history.future.length,
    history.past.length,
    hudVisible,
    open,
    redo,
    remote,
    runCommand,
    setBoardMode,
    setHudVisible,
    setOpen,
    spotlight,
    tool,
    undo,
    zoom,
  ]);

  // Cursor tracker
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
  }, [open, setZappedCount, tool, zappedElementsRef]);

  // Zoom transform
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
  }, [rootStyle, zoom, zoomTarget]);

  useEffect(() => {
    const resetOnResize = () => {
      eraseBefore.current = null;
      activePointerId.current = null;
      setHistory({ past: [], present: EMPTY_VISUAL, future: [] });
    };
    window.addEventListener('resize', resetOnResize);
    return () => window.removeEventListener('resize', resetOnResize);
  }, [activePointerId, eraseBefore, setHistory]);
}
