import type { Dispatch, SetStateAction } from 'react';
import {
  Activity,
  AlignJustify,
  ArrowUpRight,
  Bookmark,
  BoxSelect,
  Circle,
  Clock,
  Code2,
  Compass,
  Crosshair,
  Download,
  Edit3,
  Film,
  Hash,
  Layers,
  Layout,
  Lock,
  Minus,
  Move,
  PenTool,
  RotateCcw,
  Ruler,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Stamp,
  Tv,
  Type,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  STAMP_PRESETS,
  type RecordingBoardMode,
  type RecordingDockPosition,
  type RecordingGridMode,
  type RecordingPageFilter,
  type RecordingSafeFrame,
  type RecordingSpotlightShape,
  type RecordingStrokeStyle,
  type RecordingToolsCommand,
} from '../useRecordingToolsRemote';
import type { Tool, ToolsTab, VisualState, Zoom } from './recordingTypes';

export type RecordingDeckTabsProps = {
  activeTab: ToolsTab;
  setActiveTab: Dispatch<SetStateAction<ToolsTab>>;
  tool: Tool;
  strokeWidth: number;
  setStrokeWidth: Dispatch<SetStateAction<number>>;
  strokeStyle: RecordingStrokeStyle;
  setStrokeStyle: Dispatch<SetStateAction<RecordingStrokeStyle>>;
  activeStamp: string;
  calloutText: string;
  setCalloutText: Dispatch<SetStateAction<string>>;
  readingGuide: boolean;
  setReadingGuide: Dispatch<SetStateAction<boolean>>;
  crosshair: boolean;
  setCrosshair: Dispatch<SetStateAction<boolean>>;
  clickRipple: boolean;
  setClickRipple: Dispatch<SetStateAction<boolean>>;
  cursorHalo: boolean;
  setCursorHalo: Dispatch<SetStateAction<boolean>>;
  keystrokeHud: boolean;
  setKeystrokeHud: Dispatch<SetStateAction<boolean>>;
  cometTrail: boolean;
  setCometTrail: Dispatch<SetStateAction<boolean>>;
  zoom: Zoom | null;
  applyQuickZoom: (scale: number) => void;
  gridMode: RecordingGridMode;
  setGridMode: Dispatch<SetStateAction<RecordingGridMode>>;
  safeFrame: RecordingSafeFrame;
  setSafeFrame: Dispatch<SetStateAction<RecordingSafeFrame>>;
  spotlightShape: RecordingSpotlightShape;
  setSpotlightShape: Dispatch<SetStateAction<RecordingSpotlightShape>>;
  autoRedact: boolean;
  toggleAutoRedactSecrets: () => void;
  autoRedactedCount: number;
  zappedCount: number;
  restoreZappedElements: () => void;
  designMode: boolean;
  scrollLock: boolean;
  setScrollLock: Dispatch<SetStateAction<boolean>>;
  autoScroll: boolean;
  setAutoScroll: Dispatch<SetStateAction<boolean>>;
  pageFilter: RecordingPageFilter;
  setPageFilter: Dispatch<SetStateAction<RecordingPageFilter>>;
  boardMode: RecordingBoardMode;
  setBoardMode: Dispatch<SetStateAction<RecordingBoardMode>>;
  lowerThird: boolean;
  setLowerThird: Dispatch<SetStateAction<boolean>>;
  complexityBadge: boolean;
  setComplexityBadge: Dispatch<SetStateAction<boolean>>;
  watermark: boolean;
  setWatermark: Dispatch<SetStateAction<boolean>>;
  letterbox: boolean;
  setLetterbox: Dispatch<SetStateAction<boolean>>;
  agendaCard: boolean;
  setAgendaCard: Dispatch<SetStateAction<boolean>>;
  lowerThirdTitle: string;
  setLowerThirdTitle: Dispatch<SetStateAction<string>>;
  complexityTime: string;
  setComplexityTime: Dispatch<SetStateAction<string>>;
  complexitySpace: string;
  setComplexitySpace: Dispatch<SetStateAction<string>>;
  timerVisible: boolean;
  setTimerVisible: Dispatch<SetStateAction<boolean>>;
  savedScenes: Record<number, VisualState>;
  exportSvgSnapshot: () => void;
  dockPosition: RecordingDockPosition;
  setDockPosition: Dispatch<SetStateAction<RecordingDockPosition>>;
  runCommand: (command: RecordingToolsCommand) => void;
};

/** 5-category tabbed control deck for draw, optics, DOM privacy, stage boards, and timers. */
export function RecordingDeckTabs({
  activeTab,
  setActiveTab,
  tool,
  strokeWidth,
  setStrokeWidth,
  strokeStyle,
  setStrokeStyle,
  activeStamp,
  calloutText,
  setCalloutText,
  readingGuide,
  setReadingGuide,
  crosshair,
  setCrosshair,
  clickRipple,
  setClickRipple,
  cursorHalo,
  setCursorHalo,
  keystrokeHud,
  setKeystrokeHud,
  cometTrail,
  setCometTrail,
  zoom,
  applyQuickZoom,
  gridMode,
  setGridMode,
  safeFrame,
  setSafeFrame,
  spotlightShape,
  setSpotlightShape,
  autoRedact,
  toggleAutoRedactSecrets,
  autoRedactedCount,
  zappedCount,
  restoreZappedElements,
  designMode,
  scrollLock,
  setScrollLock,
  autoScroll,
  setAutoScroll,
  pageFilter,
  setPageFilter,
  boardMode,
  setBoardMode,
  lowerThird,
  setLowerThird,
  complexityBadge,
  setComplexityBadge,
  watermark,
  setWatermark,
  letterbox,
  setLetterbox,
  agendaCard,
  setAgendaCard,
  lowerThirdTitle,
  setLowerThirdTitle,
  complexityTime,
  setComplexityTime,
  complexitySpace,
  setComplexitySpace,
  timerVisible,
  setTimerVisible,
  savedScenes,
  exportSvgSnapshot,
  dockPosition,
  setDockPosition,
  runCommand,
}: RecordingDeckTabsProps) {
  return (
    <div className="recording-tools-deck" data-testid="recording-tools-deck">
      <div className="recording-tools-tabs" role="tablist" aria-label="Tool categories">
        {(
          [
            ['draw', PenTool, 'Draw & Shapes'],
            ['optics', Crosshair, 'Optics & Guides'],
            ['dom', Shield, 'DOM & Privacy'],
            ['boards', Layout, 'Boards & Stage'],
            ['timers', Clock, 'Timers & Scenes'],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={`recording-tools-tab ${activeTab === id ? 'is-active' : ''}`}
            onClick={() => setActiveTab(id)}
          >
            <Icon size={12} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {activeTab === 'draw' ? (
        <div className="recording-tools-tab-body" data-testid="tools-tab-draw">
          <div className="recording-tools-subgrid">
            {(
              [
                ['pen', PenTool, 'Precision pen'],
                ['vanish', Sparkles, 'Vanishing ink'],
                ['arrow', ArrowUpRight, 'Smart arrow'],
                ['rect', Square, 'Box frame'],
                ['ellipse', Circle, 'Circle / ellipse'],
                ['line', Minus, 'Straight line'],
                ['step', Hash, 'Step badge ①'],
                ['text', Type, 'Text callout'],
                ['stamp', Stamp, 'Verdict stamp'],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                className={tool === id ? 'is-active' : ''}
                onClick={() => runCommand({ type: 'select', tool: id })}
                aria-label={label}
                aria-pressed={tool === id}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Width</span>
            {(
              [
                [8, 'Thin'],
                [16, 'Med'],
                [26, 'Thick'],
              ] as const
            ).map(([w, lbl]) => (
              <button
                key={w}
                type="button"
                className={strokeWidth === w ? 'is-active' : ''}
                onClick={() => setStrokeWidth(w)}
              >
                {lbl}
              </button>
            ))}
            <span className="recording-tools-row-label">Style</span>
            {(['solid', 'dashed', 'glow'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={strokeStyle === st ? 'is-active' : ''}
                onClick={() => setStrokeStyle(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Stamps</span>
            {STAMP_PRESETS.map((st) => (
              <button
                key={st}
                type="button"
                className={tool === 'stamp' && activeStamp === st ? 'is-active' : ''}
                onClick={() => runCommand({ type: 'stamp-char', stamp: st })}
                aria-label={`Stamp ${st}`}
              >
                {st}
              </button>
            ))}
            <input
              type="text"
              className="recording-tools-inline-input"
              value={calloutText}
              onChange={(e) => setCalloutText(e.target.value)}
              placeholder="Callout text…"
              aria-label="Text callout label"
            />
          </div>
        </div>
      ) : null}

      {activeTab === 'optics' ? (
        <div className="recording-tools-tab-body" data-testid="tools-tab-optics">
          <div className="recording-tools-subgrid">
            <button
              type="button"
              className={tool === 'loupe' ? 'is-active' : ''}
              onClick={() => runCommand({ type: 'select', tool: 'loupe' })}
              aria-pressed={tool === 'loupe'}
            >
              <Search size={13} />
              <span>Magnifier loupe</span>
            </button>
            <button
              type="button"
              className={tool === 'measure' ? 'is-active' : ''}
              onClick={() => runCommand({ type: 'select', tool: 'measure' })}
              aria-pressed={tool === 'measure'}
            >
              <Ruler size={13} />
              <span>Pixel ruler</span>
            </button>
            <button
              type="button"
              className={readingGuide ? 'is-active' : ''}
              onClick={() => setReadingGuide((v) => !v)}
              aria-pressed={readingGuide}
            >
              <AlignJustify size={13} />
              <span>Reading guide</span>
            </button>
            <button
              type="button"
              className={crosshair ? 'is-active' : ''}
              onClick={() => setCrosshair((v) => !v)}
              aria-pressed={crosshair}
            >
              <Crosshair size={13} />
              <span>Crosshair</span>
            </button>
            <button
              type="button"
              className={clickRipple ? 'is-active' : ''}
              onClick={() => setClickRipple((v) => !v)}
              aria-pressed={clickRipple}
            >
              <Activity size={13} />
              <span>Click ripple</span>
            </button>
            <button
              type="button"
              className={cursorHalo ? 'is-active' : ''}
              onClick={() => setCursorHalo((v) => !v)}
              aria-pressed={cursorHalo}
            >
              <Compass size={13} />
              <span>Cursor halo</span>
            </button>
            <button
              type="button"
              className={keystrokeHud ? 'is-active' : ''}
              onClick={() => setKeystrokeHud((v) => !v)}
              aria-pressed={keystrokeHud}
            >
              <Code2 size={13} />
              <span>Keystroke HUD</span>
            </button>
            <button
              type="button"
              className={cometTrail ? 'is-active' : ''}
              onClick={() => setCometTrail((v) => !v)}
              aria-pressed={cometTrail}
            >
              <Wand2 size={13} />
              <span>Comet trail</span>
            </button>
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Quick Zoom</span>
            {[1.5, 2, 3].map((sc) => (
              <button
                key={sc}
                type="button"
                className={zoom?.scale === sc ? 'is-active' : ''}
                onClick={() => applyQuickZoom(sc)}
              >
                {sc}×
              </button>
            ))}
            <span className="recording-tools-row-label">Grid</span>
            {(['off', 'thirds', 'golden', 'square', 'center'] as const).map((g) => (
              <button
                key={g}
                type="button"
                className={gridMode === g ? 'is-active' : ''}
                onClick={() => setGridMode(g)}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Safe Frame</span>
            {(['off', '16:9', '9:16', '4:3'] as const).map((sf) => (
              <button
                key={sf}
                type="button"
                className={safeFrame === sf ? 'is-active' : ''}
                onClick={() => setSafeFrame(sf)}
              >
                {sf}
              </button>
            ))}
            <span className="recording-tools-row-label">Spotlight</span>
            {(['rect', 'rounded', 'circle'] as const).map((sh) => (
              <button
                key={sh}
                type="button"
                className={spotlightShape === sh ? 'is-active' : ''}
                onClick={() => setSpotlightShape(sh)}
              >
                {sh}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {activeTab === 'dom' ? (
        <div className="recording-tools-tab-body" data-testid="tools-tab-dom">
          <div className="recording-tools-subgrid">
            <button
              type="button"
              className={tool === 'blur' ? 'is-active' : ''}
              onClick={() => runCommand({ type: 'select', tool: 'blur' })}
              aria-pressed={tool === 'blur'}
            >
              <Shield size={13} />
              <span>Privacy blur</span>
            </button>
            <button
              type="button"
              className={autoRedact ? 'is-active' : ''}
              onClick={toggleAutoRedactSecrets}
              aria-pressed={autoRedact}
            >
              <ShieldAlert size={13} />
              <span>{autoRedact ? `Redacted (${autoRedactedCount})` : 'Auto-redact secrets'}</span>
            </button>
            <button
              type="button"
              className={tool === 'zap' ? 'is-active' : ''}
              onClick={() => runCommand({ type: 'select', tool: 'zap' })}
              aria-pressed={tool === 'zap'}
            >
              <Zap size={13} />
              <span>Element zapper</span>
            </button>
            {zappedCount > 0 ? (
              <button type="button" onClick={restoreZappedElements}>
                <RotateCcw size={13} />
                <span>Restore ({zappedCount})</span>
              </button>
            ) : null}
            <button
              type="button"
              className={tool === 'dom-snap' ? 'is-active' : ''}
              onClick={() => runCommand({ type: 'select', tool: 'dom-snap' })}
              aria-pressed={tool === 'dom-snap'}
            >
              <BoxSelect size={13} />
              <span>DOM inspector</span>
            </button>
            <button
              type="button"
              className={designMode ? 'is-active' : ''}
              onClick={() => runCommand({ type: 'toggle-design-mode' })}
              aria-pressed={designMode}
            >
              <Edit3 size={13} />
              <span>Live text edit</span>
            </button>
            <button
              type="button"
              className={scrollLock ? 'is-active' : ''}
              onClick={() => setScrollLock((v) => !v)}
              aria-pressed={scrollLock}
            >
              <Lock size={13} />
              <span>Scroll lock</span>
            </button>
            <button
              type="button"
              className={autoScroll ? 'is-active' : ''}
              onClick={() => setAutoScroll((v) => !v)}
              aria-pressed={autoScroll}
            >
              <Move size={13} />
              <span>Auto-scroll page</span>
            </button>
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Page Filter</span>
            {(['none', 'grayscale', 'contrast', 'invert', 'sepia'] as const).map((pf) => (
              <button
                key={pf}
                type="button"
                className={pageFilter === pf ? 'is-active' : ''}
                onClick={() => setPageFilter(pf)}
              >
                {pf}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {activeTab === 'boards' ? (
        <div className="recording-tools-tab-body" data-testid="tools-tab-boards">
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Board</span>
            {(
              [
                ['off', 'Off'],
                ['blackboard', 'Chalkboard'],
                ['whiteboard', 'Whiteboard'],
                ['blueprint', 'Blueprint'],
                ['dots', 'Dot Grid'],
                ['split-board', 'Split 45%'],
              ] as const
            ).map(([bm, lbl]) => (
              <button
                key={bm}
                type="button"
                className={boardMode === bm ? 'is-active' : ''}
                onClick={() => setBoardMode(bm)}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="recording-tools-subgrid">
            <button
              type="button"
              className={lowerThird ? 'is-active' : ''}
              onClick={() => setLowerThird((v) => !v)}
              aria-pressed={lowerThird}
            >
              <Tv size={13} />
              <span>Lower-third banner</span>
            </button>
            <button
              type="button"
              className={complexityBadge ? 'is-active' : ''}
              onClick={() => setComplexityBadge((v) => !v)}
              aria-pressed={complexityBadge}
            >
              <Code2 size={13} />
              <span>Big-O badge</span>
            </button>
            <button
              type="button"
              className={watermark ? 'is-active' : ''}
              onClick={() => setWatermark((v) => !v)}
              aria-pressed={watermark}
            >
              <Layers size={13} />
              <span>Watermark bug</span>
            </button>
            <button
              type="button"
              className={letterbox ? 'is-active' : ''}
              onClick={() => setLetterbox((v) => !v)}
              aria-pressed={letterbox}
            >
              <Film size={13} />
              <span>Cinema bars</span>
            </button>
            <button
              type="button"
              className={agendaCard ? 'is-active' : ''}
              onClick={() => setAgendaCard((v) => !v)}
              aria-pressed={agendaCard}
            >
              <Bookmark size={13} />
              <span>Agenda card</span>
            </button>
          </div>
          <div className="recording-tools-row">
            <input
              type="text"
              className="recording-tools-inline-input"
              value={lowerThirdTitle}
              onChange={(e) => setLowerThirdTitle(e.target.value)}
              placeholder="Lower-third title"
              aria-label="Lower-third title"
            />
            <input
              type="text"
              className="recording-tools-inline-input"
              value={complexityTime}
              onChange={(e) => setComplexityTime(e.target.value)}
              placeholder="Time O(n)"
              aria-label="Time complexity"
            />
            <input
              type="text"
              className="recording-tools-inline-input"
              value={complexitySpace}
              onChange={(e) => setComplexitySpace(e.target.value)}
              placeholder="Space O(1)"
              aria-label="Space complexity"
            />
          </div>
        </div>
      ) : null}

      {activeTab === 'timers' ? (
        <div className="recording-tools-tab-body" data-testid="tools-tab-timers">
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Timer</span>
            <button
              type="button"
              className={timerVisible ? 'is-active' : ''}
              onClick={() => setTimerVisible((v) => !v)}
            >
              {timerVisible ? 'Hide Timer' : 'Show Timer'}
            </button>
            {(
              [
                [60, '1m'],
                [300, '5m'],
                [900, '15m'],
                [0, 'Stopwatch'],
              ] as const
            ).map(([sec, lbl]) => (
              <button
                key={lbl}
                type="button"
                onClick={() => runCommand({ type: 'timer-action', action: 'start', seconds: sec })}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Scene Slots</span>
            {[1, 2, 3].map((slot) => (
              <span key={slot} className="recording-tools-slot-pair">
                <button
                  type="button"
                  onClick={() => runCommand({ type: 'save-scene', slot })}
                  title={`Save current annotations to Slot ${slot}`}
                >
                  Save #{slot}
                </button>
                <button
                  type="button"
                  disabled={!savedScenes[slot]}
                  onClick={() => runCommand({ type: 'load-scene', slot })}
                  title={`Restore annotations from Slot ${slot}`}
                >
                  Load #{slot}
                </button>
              </span>
            ))}
            <button type="button" onClick={exportSvgSnapshot} title="Export SVG snapshot">
              <Download size={12} /> SVG
            </button>
          </div>
          <div className="recording-tools-row">
            <span className="recording-tools-row-label">Dock</span>
            {(
              [
                ['bottom-right', 'Bottom R'],
                ['bottom-center', 'Bottom C'],
                ['top-center', 'Top C'],
                ['left', 'Left'],
                ['right', 'Right'],
              ] as const
            ).map(([pos, lbl]) => (
              <button
                key={pos}
                type="button"
                className={dockPosition === pos ? 'is-active' : ''}
                onClick={() => setDockPosition(pos)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
