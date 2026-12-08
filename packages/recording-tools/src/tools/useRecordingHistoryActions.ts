import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  RecordingBoardMode,
  RecordingGridMode,
  RecordingPageFilter,
  RecordingSafeFrame,
  RecordingStrokeStyle,
  RecordingToolsCommand,
} from '../useRecordingToolsRemote';
import { EMPTY_LIVE, type LiveStore } from './liveStore';
import { exportPngSnapshot, exportSvgSnapshot } from './recordingSnapshot';
import {
  EMPTY_VISUAL,
  commitVisual,
  sameVisual,
  type AgendaItem,
  type ShapeItem,
  type Stroke,
  type Tool,
  type VisualHistory,
  type VisualState,
} from './recordingTypes';

export interface RecordingHistoryActionsArgs {
  portalTarget?: Element | DocumentFragment | undefined;
  live: LiveStore;
  history: VisualHistory;
  color: string;
  strokeWidth: number;
  strokeStyle: RecordingStrokeStyle;
  countInTimer: MutableRefObject<number>;
  nextStrokeId: MutableRefObject<number>;
  eraseBefore: MutableRefObject<VisualState | null>;
  activePointerId: MutableRefObject<number | null>;
  zappedElementsRef: MutableRefObject<Array<{ el: HTMLElement; prevDisplay: string }>>;
  redactedElementsRef: MutableRefObject<Array<{ el: HTMLElement; prevFilter: string }>>;
  setOpen: Dispatch<SetStateAction<boolean>>;
  setHudVisible: Dispatch<SetStateAction<boolean>>;
  setCompactHud: Dispatch<SetStateAction<boolean>>;
  setTool: Dispatch<SetStateAction<Tool>>;
  setBoardMode: Dispatch<SetStateAction<RecordingBoardMode>>;
  setGridMode: Dispatch<SetStateAction<RecordingGridMode>>;
  setSafeFrame: Dispatch<SetStateAction<RecordingSafeFrame>>;
  setReadingGuide: Dispatch<SetStateAction<boolean>>;
  setCrosshair: Dispatch<SetStateAction<boolean>>;
  setClickRipple: Dispatch<SetStateAction<boolean>>;
  setCursorHalo: Dispatch<SetStateAction<boolean>>;
  setKeystrokeHud: Dispatch<SetStateAction<boolean>>;
  setCometTrail: Dispatch<SetStateAction<boolean>>;
  setLowerThird: Dispatch<SetStateAction<boolean>>;
  setWatermark: Dispatch<SetStateAction<boolean>>;
  setComplexityBadge: Dispatch<SetStateAction<boolean>>;
  setLetterbox: Dispatch<SetStateAction<boolean>>;
  setAgendaCard: Dispatch<SetStateAction<boolean>>;
  setAgendaItems: Dispatch<SetStateAction<AgendaItem[]>>;
  setAutoRedactedCount: Dispatch<SetStateAction<number>>;
  setAutoRedact: Dispatch<SetStateAction<boolean>>;
  setZappedCount: Dispatch<SetStateAction<number>>;
  setDesignMode: Dispatch<SetStateAction<boolean>>;
  setPageFilter: Dispatch<SetStateAction<RecordingPageFilter>>;
  setFreezeAnimations: Dispatch<SetStateAction<boolean>>;
  setScrollLock: Dispatch<SetStateAction<boolean>>;
  setAutoScroll: Dispatch<SetStateAction<boolean>>;
  setTimerVisible: Dispatch<SetStateAction<boolean>>;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  setTimerSeconds: Dispatch<SetStateAction<number>>;
  setTimerMode: Dispatch<SetStateAction<'countdown' | 'stopwatch'>>;
  setCountInSeconds: Dispatch<SetStateAction<number | null>>;
  setVanishingStrokes: Dispatch<SetStateAction<Array<Stroke & { expiresAt: number }>>>;
  setRipples: Dispatch<SetStateAction<Array<{ id: number; x: number; y: number }>>>;
  setPressedKeys: Dispatch<SetStateAction<string[]>>;
  setHistory: Dispatch<SetStateAction<VisualHistory>>;
}

/** Provides undo/redo/clear/reset/snapshot/focus-rect actions for recording overlays. */
export function useRecordingHistoryActions({
  portalTarget,
  live,
  history,
  color,
  strokeWidth,
  strokeStyle,
  countInTimer,
  nextStrokeId,
  eraseBefore,
  activePointerId,
  zappedElementsRef,
  redactedElementsRef,
  setOpen,
  setHudVisible,
  setCompactHud,
  setTool,
  setBoardMode,
  setGridMode,
  setSafeFrame,
  setReadingGuide,
  setCrosshair,
  setClickRipple,
  setCursorHalo,
  setKeystrokeHud,
  setCometTrail,
  setLowerThird,
  setWatermark,
  setComplexityBadge,
  setLetterbox,
  setAgendaCard,
  setAgendaItems,
  setAutoRedactedCount,
  setAutoRedact,
  setZappedCount,
  setDesignMode,
  setPageFilter,
  setFreezeAnimations,
  setScrollLock,
  setAutoScroll,
  setTimerVisible,
  setTimerRunning,
  setTimerSeconds,
  setTimerMode,
  setCountInSeconds,
  setVanishingStrokes,
  setRipples,
  setPressedKeys,
  setHistory,
}: RecordingHistoryActionsArgs) {
  const { zoom } = history.present;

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
  }, [eraseBefore, setHistory]);

  const endGesture = useCallback(() => {
    finishErase();
    activePointerId.current = null;
    live.set({ start: null, end: null, draft: null, domHover: null });
  }, [activePointerId, finishErase, live]);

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
  }, [finishErase, setHistory]);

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
  }, [finishErase, setHistory]);

  const clear = useCallback(() => {
    finishErase();
    activePointerId.current = null;
    setHistory((current) => commitVisual(current, EMPTY_VISUAL));
    setVanishingStrokes([]);
    live.set({ draft: null, start: null, end: null });
  }, [activePointerId, finishErase, live, setHistory, setVanishingStrokes]);

  const restoreZappedElements = useCallback(() => {
    for (const item of zappedElementsRef.current) {
      item.el.style.display = item.prevDisplay;
    }
    zappedElementsRef.current = [];
    setZappedCount(0);
  }, [setZappedCount, zappedElementsRef]);

  const restoreAllDomChanges = useCallback(() => {
    restoreZappedElements();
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
  }, [
    redactedElementsRef,
    restoreZappedElements,
    setAutoRedact,
    setAutoRedactedCount,
    setAutoScroll,
    setDesignMode,
    setFreezeAnimations,
    setPageFilter,
    setScrollLock,
  ]);

  const triggerCountIn = useCallback(
    (seconds = 3) => {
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
    },
    [countInTimer, setCountInSeconds],
  );

  const exportPng = useCallback(() => exportPngSnapshot(portalTarget), [portalTarget]);
  const exportSvg = useCallback(() => exportSvgSnapshot(portalTarget), [portalTarget]);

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
  }, [
    activePointerId,
    countInTimer,
    eraseBefore,
    live,
    restoreAllDomChanges,
    setAgendaCard,
    setAgendaItems,
    setBoardMode,
    setClickRipple,
    setCometTrail,
    setCompactHud,
    setComplexityBadge,
    setCountInSeconds,
    setCrosshair,
    setCursorHalo,
    setGridMode,
    setHistory,
    setHudVisible,
    setKeystrokeHud,
    setLetterbox,
    setLowerThird,
    setPressedKeys,
    setReadingGuide,
    setRipples,
    setSafeFrame,
    setTimerMode,
    setTimerRunning,
    setTimerSeconds,
    setTimerVisible,
    setTool,
    setVanishingStrokes,
    setWatermark,
  ]);

  const close = useCallback(() => {
    resetAll();
    setOpen(false);
  }, [resetAll, setOpen]);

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
    [finishErase, live, setHistory],
  );

  const applyFocusRect = useCallback(
    (command: Extract<RecordingToolsCommand, { type: 'focus-rect' }>) => {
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
    },
    [color, finishErase, nextStrokeId, setHistory, setOpen, strokeStyle, strokeWidth, zoom],
  );

  const zapPoint = useCallback(
    (x: number, y: number) => {
      setOpen(true);
      const target = document
        .elementsFromPoint(x, y)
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
    },
    [setOpen, setZappedCount, zappedElementsRef],
  );

  return {
    finishErase,
    endGesture,
    undo,
    redo,
    clear,
    restoreZappedElements,
    triggerCountIn,
    exportPng,
    exportSvg,
    resetAll,
    close,
    applyQuickZoom,
    applyFocusRect,
    zapPoint,
  };
}
