import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  RECORDING_TOOLS_COMMAND_EVENT,
  publishRecordingToolsState,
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
} from '../useRecordingToolsRemote';
import type { Tool, VisualHistory, VisualState } from './recordingTypes';
import { RECORDING_UI_SELECTOR, redactSecretsIn } from './secretRedaction';

export interface RecordingDomObserverArgs {
  open: boolean;
  remote: boolean;
  tool: Tool;
  color: string;
  strokeWidth: number;
  strokeStyle: RecordingStrokeStyle;
  activeStamp: string;
  spotlightShape: RecordingSpotlightShape;
  boardMode: RecordingBoardMode;
  gridMode: RecordingGridMode;
  safeFrame: RecordingSafeFrame;
  readingGuide: boolean;
  crosshair: boolean;
  clickRipple: boolean;
  cursorHalo: boolean;
  keystrokeHud: boolean;
  cometTrail: boolean;
  lowerThird: boolean;
  watermark: boolean;
  complexityBadge: boolean;
  letterbox: boolean;
  agendaCard: boolean;
  autoRedact: boolean;
  autoRedactedCount: number;
  zappedCount: number;
  designMode: boolean;
  pageFilter: RecordingPageFilter;
  freezeAnimations: boolean;
  scrollLock: boolean;
  autoScroll: boolean;
  timerVisible: boolean;
  timerRunning: boolean;
  timerSeconds: number;
  savedScenes: Record<number, VisualState>;
  dockPosition: RecordingDockPosition;
  vanishDuration: number;
  arrowStyle: RecordingArrowStyle;
  loupeFactor: number;
  loupeRadius: number;
  blurStyle: RecordingBlurStyle;
  highlightBlend: RecordingHighlightBlend;
  calloutSize: RecordingCalloutSize;
  calloutTheme: RecordingCalloutTheme;
  spotlightPulse: boolean;
  letterboxRatio: RecordingLetterboxRatio;
  lowerThirdTitle: string;
  lowerThirdSub: string;
  watermarkText: string;
  countInSeconds: number | null;
  totalMarks: number;
  history: VisualHistory;
  wasRemote: MutableRefObject<boolean>;
  countInTimer: MutableRefObject<number>;
  eraseBefore: MutableRefObject<VisualState | null>;
  zappedElementsRef: MutableRefObject<Array<{ el: HTMLElement; prevDisplay: string }>>;
  redactedElementsRef: MutableRefObject<Array<{ el: HTMLElement; prevFilter: string }>>;
  setOpen: Dispatch<SetStateAction<boolean>>;
  setHudVisible: Dispatch<SetStateAction<boolean>>;
  setRemote: Dispatch<SetStateAction<boolean>>;
  setAutoRedactedCount: Dispatch<SetStateAction<number>>;
  runCommand: (command: RecordingToolsCommand) => void;
  close: () => void;
}

/** Manages auto-redaction observer, remote command bridge, state publishing, and unmount cleanup. */
export function useRecordingDomObservers({
  open,
  remote,
  tool,
  color,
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
  autoRedact,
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
  savedScenes,
  dockPosition,
  vanishDuration,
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
  lowerThirdSub,
  watermarkText,
  countInSeconds,
  totalMarks,
  history,
  wasRemote,
  countInTimer,
  eraseBefore,
  zappedElementsRef,
  redactedElementsRef,
  setOpen,
  setHudVisible,
  setRemote,
  setAutoRedactedCount,
  runCommand,
  close,
}: RecordingDomObserverArgs) {
  const { spotlight, zoom } = history.present;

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
  }, [autoRedact, redactedElementsRef, setAutoRedactedCount]);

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
  }, [runCommand, setHudVisible, setOpen]);

  useEffect(() => subscribeRecordingToolsRemote(setRemote), [setRemote]);

  useEffect(() => {
    if (wasRemote.current && !remote) close();
    wasRemote.current = remote;
  }, [close, remote, wasRemote]);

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
    eraseBefore,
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
    [countInTimer, redactedElementsRef, zappedElementsRef],
  );
}
