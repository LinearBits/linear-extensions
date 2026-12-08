import { useCallback, type Dispatch, type SetStateAction } from 'react';
import {
  HIGHLIGHT_COLORS,
  type RecordingArrowStyle,
  type RecordingBlurStyle,
  type RecordingCalloutSize,
  type RecordingCalloutTheme,
  type RecordingDockPosition,
  type RecordingHighlightBlend,
  type RecordingLetterboxRatio,
  type RecordingSpotlightShape,
  type RecordingStrokeStyle,
  type RecordingToolsCommand,
} from '../useRecordingToolsRemote';
import { commitVisual, type Tool, type VisualState } from './recordingTypes';
import {
  useRecordingHistoryActions,
  type RecordingHistoryActionsArgs,
} from './useRecordingHistoryActions';

export interface UseRecordingCommandHandlerArgs extends RecordingHistoryActionsArgs {
  savedScenes: Record<number, VisualState>;
  timerMode: 'countdown' | 'stopwatch';
  setDockPosition: Dispatch<SetStateAction<RecordingDockPosition>>;
  setColor: Dispatch<SetStateAction<string>>;
  setStrokeWidth: Dispatch<SetStateAction<number>>;
  setStrokeStyle: Dispatch<SetStateAction<RecordingStrokeStyle>>;
  setActiveStamp: Dispatch<SetStateAction<string>>;
  setCalloutText: Dispatch<SetStateAction<string>>;
  setSpotlightShape: Dispatch<SetStateAction<RecordingSpotlightShape>>;
  setSpotlightDarkness: Dispatch<SetStateAction<number>>;
  setLowerThirdTitle: Dispatch<SetStateAction<string>>;
  setLowerThirdSub: Dispatch<SetStateAction<string>>;
  setWatermarkText: Dispatch<SetStateAction<string>>;
  setComplexityTime: Dispatch<SetStateAction<string>>;
  setComplexitySpace: Dispatch<SetStateAction<string>>;
  setAutoScrollSpeed: Dispatch<SetStateAction<number>>;
  setSavedScenes: Dispatch<SetStateAction<Record<number, VisualState>>>;
  setVanishDuration: Dispatch<SetStateAction<number>>;
  setArrowStyle: Dispatch<SetStateAction<RecordingArrowStyle>>;
  setLoupeFactor: Dispatch<SetStateAction<number>>;
  setLoupeRadius: Dispatch<SetStateAction<number>>;
  setBlurStyle: Dispatch<SetStateAction<RecordingBlurStyle>>;
  setHighlightBlend: Dispatch<SetStateAction<RecordingHighlightBlend>>;
  setCalloutSize: Dispatch<SetStateAction<RecordingCalloutSize>>;
  setCalloutTheme: Dispatch<SetStateAction<RecordingCalloutTheme>>;
  setSpotlightPulse: Dispatch<SetStateAction<boolean>>;
  setLetterboxRatio: Dispatch<SetStateAction<RecordingLetterboxRatio>>;
}

/** Dispatches RecordingToolsCommand messages onto overlay state and history actions. */
export function useRecordingCommandHandler(args: UseRecordingCommandHandlerArgs) {
  const actions = useRecordingHistoryActions(args);
  const {
    history,
    savedScenes,
    timerMode,
    redactedElementsRef,
    setOpen,
    setDockPosition,
    setTool,
    setColor,
    setStrokeWidth,
    setStrokeStyle,
    setActiveStamp,
    setCalloutText,
    setSpotlightShape,
    setSpotlightDarkness,
    setReadingGuide,
    setCrosshair,
    setGridMode,
    setSafeFrame,
    setClickRipple,
    setCursorHalo,
    setKeystrokeHud,
    setCometTrail,
    setBoardMode,
    setLowerThird,
    setLowerThirdTitle,
    setLowerThirdSub,
    setWatermark,
    setWatermarkText,
    setComplexityBadge,
    setComplexityTime,
    setComplexitySpace,
    setLetterbox,
    setAgendaCard,
    setAgendaItems,
    setAutoRedact,
    setDesignMode,
    setPageFilter,
    setFreezeAnimations,
    setScrollLock,
    setAutoScroll,
    setAutoScrollSpeed,
    setTimerVisible,
    setTimerRunning,
    setTimerSeconds,
    setTimerMode,
    setSavedScenes,
    setVanishDuration,
    setArrowStyle,
    setLoupeFactor,
    setLoupeRadius,
    setBlurStyle,
    setHighlightBlend,
    setCalloutSize,
    setCalloutTheme,
    setSpotlightPulse,
    setLetterboxRatio,
    setHistory,
  } = args;

  const {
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
  } = actions;

  const runCommand = useCallback(
    (command: RecordingToolsCommand) => {
      switch (command.type) {
        case 'select':
          endGesture();
          setOpen(true);
          setTool(command.tool as Tool);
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
          exportSvg();
          return;
        case 'request-snapshot':
          void exportPng();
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
        case 'focus-rect':
          applyFocusRect(command);
          return;
        case 'zap-point':
          zapPoint(command.x, command.y);
          return;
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
      applyFocusRect,
      applyQuickZoom,
      clear,
      close,
      endGesture,
      exportPng,
      exportSvg,
      finishErase,
      history.present,
      redactedElementsRef,
      redo,
      resetAll,
      restoreZappedElements,
      savedScenes,
      setActiveStamp,
      setAgendaCard,
      setAgendaItems,
      setArrowStyle,
      setAutoRedact,
      setAutoScroll,
      setAutoScrollSpeed,
      setBlurStyle,
      setBoardMode,
      setCalloutSize,
      setCalloutText,
      setCalloutTheme,
      setClickRipple,
      setColor,
      setCometTrail,
      setComplexityBadge,
      setComplexitySpace,
      setComplexityTime,
      setCrosshair,
      setCursorHalo,
      setDesignMode,
      setDockPosition,
      setFreezeAnimations,
      setGridMode,
      setHighlightBlend,
      setHistory,
      setKeystrokeHud,
      setLetterbox,
      setLetterboxRatio,
      setLoupeFactor,
      setLoupeRadius,
      setLowerThird,
      setLowerThirdSub,
      setLowerThirdTitle,
      setOpen,
      setPageFilter,
      setReadingGuide,
      setSafeFrame,
      setSavedScenes,
      setScrollLock,
      setSpotlightDarkness,
      setSpotlightPulse,
      setSpotlightShape,
      setStrokeStyle,
      setStrokeWidth,
      setTimerMode,
      setTimerRunning,
      setTimerSeconds,
      setTimerVisible,
      setTool,
      setVanishDuration,
      setWatermark,
      setWatermarkText,
      timerMode,
      triggerCountIn,
      undo,
      zapPoint,
    ],
  );

  return {
    finishErase,
    undo,
    redo,
    clear,
    restoreZappedElements,
    applyQuickZoom,
    exportSvgSnapshot: exportSvg,
    close,
    runCommand,
  };
}
