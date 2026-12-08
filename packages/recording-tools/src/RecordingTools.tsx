import { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  HIGHLIGHT_COLORS,
  STAMP_PRESETS,
  isRecordingToolsRemoteAttached,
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
} from './useRecordingToolsRemote';
import './recordingTools.css';
import { createLiveStore } from './tools/liveStore';
import { LiveSelection } from './tools/RecordingOverlayLayers';
import { RecordingHudPanel } from './tools/RecordingHudPanel';
import { RecordingStageOverlays } from './tools/RecordingStageOverlays';
import {
  EMPTY_VISUAL,
  type Stroke,
  type Tool,
  type ToolsTab,
  type VisualHistory,
  type VisualState,
} from './tools/recordingTypes';
import { useRecordingCommandHandler } from './tools/useRecordingCommandHandler';
import { useRecordingEffects } from './tools/useRecordingEffects';
import { useRecordingPointerDrawing } from './tools/useRecordingPointerDrawing';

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
  const toggleAutoRedactSecrets = useCallback(() => setAutoRedact((on) => !on), []);

  const commands = useRecordingCommandHandler({
    portalTarget,
    live,
    history,
    color,
    strokeWidth,
    strokeStyle,
    savedScenes,
    timerMode,
    countInTimer,
    nextStrokeId,
    eraseBefore,
    activePointerId,
    zappedElementsRef,
    redactedElementsRef,
    setOpen,
    setHudVisible,
    setCompactHud,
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
    setAutoRedactedCount,
    setAutoRedact,
    setZappedCount,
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
    setCountInSeconds,
    setVanishingStrokes,
    setRipples,
    setPressedKeys,
    setHistory,
  });

  useRecordingEffects({
    open,
    hudVisible,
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
    autoScrollSpeed,
    timerVisible,
    timerRunning,
    timerSeconds,
    timerMode,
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
    vanishingStrokes,
    pressedKeys,
    zoomTarget,
    live,
    wasRemote,
    countInTimer,
    eraseBefore,
    activePointerId,
    zappedElementsRef,
    redactedElementsRef,
    rootStyle,
    setOpen,
    setHudVisible,
    setRemote,
    setAutoRedactedCount,
    setZappedCount,
    setBoardMode,
    setVanishingStrokes,
    setRipples,
    setPressedKeys,
    setTimerSeconds,
    setTimerRunning,
    setHistory,
    runCommand: commands.runCommand,
    undo: commands.undo,
    redo: commands.redo,
    clear: commands.clear,
    close: commands.close,
  });

  const drawing = useRecordingPointerDrawing({
    tool,
    color,
    strokeWidth,
    strokeStyle,
    activeStamp,
    calloutText,
    calloutSize,
    calloutTheme,
    vanishDuration,
    arrowStyle,
    zoom,
    live,
    history,
    nextStrokeId,
    eraseBefore,
    activePointerId,
    finishErase: commands.finishErase,
    setTool,
    setHistory,
    setVanishingStrokes,
  });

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

      {/* Pointer Capture Surface */}
      {capturing ? (
        <div
          className={`recording-tools-capture is-${tool}`}
          onPointerDown={drawing.onPointerDown}
          onPointerMove={drawing.onPointerMove}
          onPointerUp={drawing.onPointerUp}
          onPointerCancel={drawing.onPointerCancel}
          data-testid="recording-capture"
          aria-label={`${tool} canvas`}
        />
      ) : null}
      {capturing ? <LiveSelection store={live} tool={tool} /> : null}

      <RecordingHudPanel
        remote={remote}
        open={open}
        showLauncher={showLauncher}
        hudVisible={hudVisible}
        compactHud={compactHud}
        color={color}
        canUndo={history.past.length > 0 || Boolean(eraseBefore.current)}
        canRedo={history.future.length > 0}
        totalMarks={totalMarks}
        hasSpotlight={Boolean(spotlight)}
        onOpen={() => setOpen(true)}
        onToggleCompact={() => setCompactHud((v) => !v)}
        onHideHud={() => setHudVisible(false)}
        onClose={commands.close}
        onSelectColor={setColor}
        onUndo={commands.undo}
        onRedo={commands.redo}
        onClear={commands.clear}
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
        applyQuickZoom={commands.applyQuickZoom}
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
        restoreZappedElements={commands.restoreZappedElements}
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
        exportSvgSnapshot={commands.exportSvgSnapshot}
        dockPosition={dockPosition}
        setDockPosition={setDockPosition}
        runCommand={commands.runCommand}
      />
    </div>,
    portalTarget ?? document.body,
  );
}
