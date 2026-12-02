import type { CSSProperties, Dispatch, SetStateAction } from 'react';
import { Clock, Pause, Play, RotateCcw, X } from 'lucide-react';
import type {
  RecordingArrowStyle,
  RecordingBlurStyle,
  RecordingBoardMode,
  RecordingGridMode,
  RecordingHighlightBlend,
  RecordingLetterboxRatio,
  RecordingSafeFrame,
  RecordingSpotlightShape,
  RecordingStrokeStyle,
} from '../useRecordingToolsRemote';
import type { LiveStore } from './liveStore';
import {
  ArrowHeadMarker,
  LiveDomSnap,
  LiveGuides,
  LiveInk,
  LivePointerFx,
  ShapeMark,
  StrokePolyline,
} from './RecordingOverlayLayers';
import {
  formatTimerClock,
  type AgendaItem,
  type BadgeItem,
  type Rect,
  type ShapeItem,
  type Stroke,
  type Tool,
} from './recordingTypes';

export type RecordingStageOverlaysProps = {
  live: LiveStore;
  tool: Tool;
  color: string;
  strokeWidth: number;
  strokeStyle: RecordingStrokeStyle;
  arrowStyle: RecordingArrowStyle;
  highlightBlend: RecordingHighlightBlend;
  boardMode: RecordingBoardMode;
  gridMode: RecordingGridMode;
  safeFrame: RecordingSafeFrame;
  letterbox: boolean;
  letterboxRatio: RecordingLetterboxRatio;
  blurs: Rect[];
  blurStyle: RecordingBlurStyle;
  spotlight: Rect | null;
  spotlightShape: RecordingSpotlightShape;
  spotlightPulse: boolean;
  spotlightDarkness: number;
  readingGuide: boolean;
  crosshair: boolean;
  loupeFactor: number;
  loupeRadius: number;
  countInSeconds: number | null;
  hasInkElements: boolean;
  strokes: Stroke[];
  vanishingStrokes: Array<Stroke & { expiresAt: number }>;
  shapes: ShapeItem[];
  badges: BadgeItem[];
  cursorHalo: boolean;
  cometTrail: boolean;
  ripples: Array<{ id: number; x: number; y: number }>;
  lowerThird: boolean;
  lowerThirdTitle: string;
  lowerThirdSub: string;
  complexityBadge: boolean;
  complexityTime: string;
  complexitySpace: string;
  watermark: boolean;
  watermarkText: string;
  timerVisible: boolean;
  timerSeconds: number;
  timerRunning: boolean;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  timerMode: 'countdown' | 'stopwatch';
  setTimerSeconds: Dispatch<SetStateAction<number>>;
  agendaCard: boolean;
  setAgendaCard: Dispatch<SetStateAction<boolean>>;
  agendaItems: AgendaItem[];
  setAgendaItems: Dispatch<SetStateAction<AgendaItem[]>>;
  keystrokeHud: boolean;
  pressedKeys: string[];
};

/**
 * Renders the active recording canvas layers: studio backdrop, alignment guides,
 * cinema effects, committed and live ink annotations, and presenter overlays.
 */
export function RecordingStageOverlays({
  live,
  tool,
  color,
  strokeWidth,
  strokeStyle,
  arrowStyle,
  highlightBlend,
  boardMode,
  gridMode,
  safeFrame,
  letterbox,
  letterboxRatio,
  blurs,
  blurStyle,
  spotlight,
  spotlightShape,
  spotlightPulse,
  spotlightDarkness,
  readingGuide,
  crosshair,
  loupeFactor,
  loupeRadius,
  countInSeconds,
  hasInkElements,
  strokes,
  vanishingStrokes,
  shapes,
  badges,
  cursorHalo,
  cometTrail,
  ripples,
  lowerThird,
  lowerThirdTitle,
  lowerThirdSub,
  complexityBadge,
  complexityTime,
  complexitySpace,
  watermark,
  watermarkText,
  timerVisible,
  timerSeconds,
  timerRunning,
  setTimerRunning,
  timerMode,
  setTimerSeconds,
  agendaCard,
  setAgendaCard,
  agendaItems,
  setAgendaItems,
  keystrokeHud,
  pressedKeys,
}: RecordingStageOverlaysProps) {
  return (
    <>
      {boardMode !== 'off' ? (
        <div
          className={`recording-tools-board is-${boardMode}`}
          data-testid="recording-board"
          aria-hidden="true"
        />
      ) : null}

      {gridMode !== 'off' ? (
        <div
          className={`recording-tools-grid is-${gridMode}`}
          data-testid="recording-grid"
          aria-hidden="true"
        />
      ) : null}
      {safeFrame !== 'off' ? (
        <div
          className={`recording-tools-safeframe is-${safeFrame.replace(':', '-')}`}
          data-testid="recording-safeframe"
          aria-hidden="true"
        >
          <span>{safeFrame} SAFE FRAME</span>
        </div>
      ) : null}

      {letterbox ? (
        <div
          data-testid="recording-letterbox"
          className={`recording-tools-letterbox ratio-${letterboxRatio.replace(/[:.]/g, '-')}`}
          aria-hidden="true"
        >
          <div className="recording-tools-letterbox-bar is-top" />
          <div className="recording-tools-letterbox-bar is-bottom" />
        </div>
      ) : null}

      {blurs.map((rect, idx) => (
        <div
          key={idx}
          className={`recording-tools-blur-box ${blurStyle === 'pixelate' ? 'is-pixelate' : ''}`}
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
          }}
          data-testid="recording-blur-box"
          aria-hidden="true"
        />
      ))}

      {spotlight ? (
        <div
          className={`recording-tools-spotlight shape-${spotlightShape} ${spotlightPulse ? 'is-pulsing' : ''}`}
          style={
            {
              left: spotlight.x,
              top: spotlight.y,
              width: spotlight.width,
              height: spotlight.height,
              '--spotlight-alpha': spotlightDarkness / 100,
            } as CSSProperties
          }
          data-testid="recording-spotlight"
          aria-hidden="true"
        />
      ) : null}

      {readingGuide || crosshair || tool === 'loupe' ? (
        <LiveGuides
          store={live}
          readingGuide={readingGuide}
          crosshair={crosshair}
          loupe={tool === 'loupe'}
          loupeFactor={loupeFactor}
          loupeRadius={loupeRadius}
        />
      ) : null}

      {countInSeconds !== null ? (
        <div
          className="recording-tools-count-in"
          aria-live="assertive"
          data-testid="recording-count-in"
        >
          <div
            className={`recording-count-in-number ${countInSeconds === 0 ? 'is-go' : ''}`}
            key={countInSeconds}
          >
            {countInSeconds === 0 ? 'REC' : countInSeconds}
          </div>
        </div>
      ) : null}

      {tool === 'dom-snap' ? <LiveDomSnap store={live} /> : null}

      {hasInkElements ? (
        <svg
          className="recording-tools-ink"
          viewBox={`0 0 ${window.innerWidth} ${window.innerHeight}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          data-testid="recording-ink"
        >
          <ArrowHeadMarker id="recording-arrow-head" />
          {[...strokes, ...vanishingStrokes].map((stroke) => (
            <StrokePolyline key={stroke.id} stroke={stroke} highlightBlend={highlightBlend} />
          ))}
          {shapes.map((shape) => (
            <ShapeMark key={shape.id} shape={shape} markerId="recording-arrow-head" />
          ))}
          {badges.map((badge) => (
            <g key={badge.id} transform={`translate(${badge.x}, ${badge.y})`}>
              {badge.kind === 'text' ? (
                <>
                  <rect
                    x={-6}
                    y={-22}
                    width={Math.max(
                      64,
                      badge.label.length *
                        (badge.size === 'display' ? 12 : badge.size === 'large' ? 10 : 8.5) +
                        (badge.size === 'display' ? 24 : 16),
                    )}
                    height={badge.size === 'display' ? 38 : badge.size === 'large' ? 32 : 28}
                    rx={badge.size === 'display' ? 8 : 6}
                    fill={
                      badge.theme === 'accent'
                        ? badge.color
                        : badge.theme === 'outline'
                          ? 'rgba(9, 14, 24, 0.45)'
                          : 'rgba(9, 14, 24, 0.92)'
                    }
                    stroke={badge.color}
                    strokeWidth={badge.theme === 'outline' ? '3' : '2'}
                  />
                  <text
                    x={4}
                    y={badge.size === 'display' ? 2 : badge.size === 'large' ? -1 : -4}
                    fill={badge.theme === 'accent' ? '#032217' : badge.color}
                    fontSize={
                      badge.size === 'display' ? '18' : badge.size === 'large' ? '15' : '13'
                    }
                    fontWeight="800"
                  >
                    {badge.label}
                  </text>
                </>
              ) : (
                <text
                  x={0}
                  y={0}
                  fill={badge.color}
                  fontSize={badge.kind === 'stamp' ? '28' : '26'}
                  fontWeight="800"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {badge.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      ) : null}

      <LiveInk
        store={live}
        tool={tool}
        color={color}
        strokeWidth={strokeWidth}
        strokeStyle={strokeStyle}
        arrowStyle={arrowStyle}
        highlightBlend={highlightBlend}
      />

      {tool === 'laser' || cursorHalo || cometTrail ? (
        <LivePointerFx
          store={live}
          laser={tool === 'laser'}
          cursorHalo={cursorHalo}
          cometTrail={cometTrail}
          color={color}
        />
      ) : null}
      {ripples.map((r) => (
        <div
          key={r.id}
          className="recording-tools-ripple"
          style={{ left: r.x, top: r.y }}
          aria-hidden="true"
        />
      ))}

      {lowerThird ? (
        <div className="recording-tools-lower-third" data-testid="recording-lower-third">
          <div className="recording-tools-lt-accent" />
          <div className="recording-tools-lt-body">
            <strong>{lowerThirdTitle}</strong>
            <span>{lowerThirdSub}</span>
          </div>
        </div>
      ) : null}

      {complexityBadge ? (
        <div className="recording-tools-complexity-pill" data-testid="recording-complexity-badge">
          <span>
            Time: <b>{complexityTime}</b>
          </span>
          <span className="recording-tools-dot-sep">·</span>
          <span>
            Space: <b>{complexitySpace}</b>
          </span>
        </div>
      ) : null}

      {watermark ? (
        <div className="recording-tools-watermark" data-testid="recording-watermark">
          <span className="recording-tools-live-dot" />
          <span>{watermarkText}</span>
        </div>
      ) : null}

      {timerVisible ? (
        <div className="recording-tools-timer-widget" data-testid="recording-timer-widget">
          <Clock size={14} />
          <strong>{formatTimerClock(timerSeconds)}</strong>
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            aria-label={timerRunning ? 'Pause presenter timer' : 'Start presenter timer'}
          >
            {timerRunning ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              setTimerSeconds(timerMode === 'stopwatch' ? 0 : 300);
            }}
            aria-label="Reset presenter timer"
          >
            <RotateCcw size={12} />
          </button>
        </div>
      ) : null}

      {agendaCard ? (
        <div className="recording-tools-agenda-card" data-testid="recording-agenda-card">
          <div className="recording-tools-agenda-head">
            <strong>Session Agenda</strong>
            <button
              type="button"
              onClick={() => setAgendaCard(false)}
              aria-label="Close session agenda"
            >
              <X size={12} />
            </button>
          </div>
          <ul>
            {agendaItems.map((item, idx) => (
              <li key={idx} className={item.done ? 'is-done' : ''}>
                <label>
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() =>
                      setAgendaItems((prev) =>
                        prev.map((entry, i) =>
                          i === idx ? { ...entry, done: !entry.done } : entry,
                        ),
                      )
                    }
                  />
                  <span>{item.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {keystrokeHud && pressedKeys.length > 0 ? (
        <div className="recording-tools-keystroke-hud" data-testid="recording-keystroke-hud">
          {pressedKeys.map((k, idx) => (
            <kbd key={`${k}-${idx}`}>{k}</kbd>
          ))}
        </div>
      ) : null}
    </>
  );
}
