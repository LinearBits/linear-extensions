import { memo, useMemo, type CSSProperties } from 'react';
import type { RecordingArrowStyle, RecordingHighlightBlend } from '../useRecordingToolsRemote';
import { useLiveGesture, type LiveStore } from './liveStore';
import { rectBetween } from './recordingGeometry';
import {
  SELECTION_TOOLS,
  isShapeTool,
  type ShapeItem,
  type Stroke,
  type Tool,
} from './recordingTypes';

/**
 * One ink stroke. Memoized: the overlay re-renders on every pointer move while
 * drawing or tracking the cursor, and a committed stroke (up to 2000 points)
 * must not rebuild its point list each time; only the stroke being drawn does.
 */
export const StrokePolyline = memo(function StrokePolyline({
  stroke,
  highlightBlend,
}: {
  stroke: Stroke;
  highlightBlend: RecordingHighlightBlend;
}) {
  const points = useMemo(
    () => stroke.points.map((point) => `${point.x},${point.y}`).join(' '),
    [stroke.points],
  );
  return (
    <polyline
      points={points}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width ?? 22}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={stroke.style === 'dashed' ? '14 10' : undefined}
      style={{
        ...(stroke.style === 'glow'
          ? { filter: `drop-shadow(0 0 8px ${stroke.color})` }
          : undefined),
        mixBlendMode: stroke.isPen ? undefined : highlightBlend,
      }}
      opacity={stroke.isPen ? '0.95' : '0.66'}
    />
  );
});

/** Reusable SVG arrowhead definition scoped by `id`. */
export function ArrowHeadMarker({ id }: { id: string }) {
  return (
    <defs>
      <marker
        id={id}
        viewBox="0 0 10 10"
        refX="7"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
      </marker>
    </defs>
  );
}

/** One shape; shared by the committed ink layer and the live drag preview. */
export const ShapeMark = memo(function ShapeMark({
  shape,
  markerId,
}: {
  shape: ShapeItem;
  markerId: string;
}) {
  const r = rectBetween(shape.start, shape.end);
  const dash = shape.style === 'dashed' ? '10 7' : undefined;
  if (shape.kind === 'rect') {
    return (
      <rect
        x={r.x}
        y={r.y}
        width={r.width}
        height={r.height}
        rx={8}
        fill="none"
        stroke={shape.color}
        strokeWidth={shape.width}
        strokeDasharray={dash}
      />
    );
  }
  if (shape.kind === 'ellipse') {
    return (
      <ellipse
        cx={r.x + r.width / 2}
        cy={r.y + r.height / 2}
        rx={Math.max(4, r.width / 2)}
        ry={Math.max(4, r.height / 2)}
        fill="none"
        stroke={shape.color}
        strokeWidth={shape.width}
        strokeDasharray={dash}
      />
    );
  }
  if (shape.kind === 'arrow') {
    const currentArrowStyle = shape.arrowStyle ?? 'straight';
    const markerStart = currentArrowStyle === 'double' ? `url(#${markerId})` : undefined;
    const markerEnd = `url(#${markerId})`;
    if (currentArrowStyle === 'curved') {
      const dx = shape.end.x - shape.start.x;
      const dy = shape.end.y - shape.start.y;
      const cx = (shape.start.x + shape.end.x) / 2 - dy * 0.28;
      const cy = (shape.start.y + shape.end.y) / 2 + dx * 0.28;
      return (
        <g style={{ color: shape.color }}>
          <path
            d={`M ${shape.start.x} ${shape.start.y} Q ${cx} ${cy} ${shape.end.x} ${shape.end.y}`}
            fill="none"
            stroke={shape.color}
            strokeWidth={shape.width}
            strokeLinecap="round"
            strokeDasharray={dash}
            markerStart={markerStart}
            markerEnd={markerEnd}
          />
        </g>
      );
    }
    return (
      <g style={{ color: shape.color }}>
        <line
          x1={shape.start.x}
          y1={shape.start.y}
          x2={shape.end.x}
          y2={shape.end.y}
          stroke={shape.color}
          strokeWidth={shape.width}
          strokeLinecap="round"
          strokeDasharray={dash}
          markerStart={markerStart}
          markerEnd={markerEnd}
        />
      </g>
    );
  }
  const dist = Math.round(Math.hypot(shape.end.x - shape.start.x, shape.end.y - shape.start.y));
  return (
    <g style={{ color: shape.color }}>
      <line
        x1={shape.start.x}
        y1={shape.start.y}
        x2={shape.end.x}
        y2={shape.end.y}
        stroke={shape.color}
        strokeWidth={shape.width}
        strokeLinecap="round"
        strokeDasharray={shape.kind === 'measure' ? '6 4' : dash}
      />
      {shape.kind === 'measure' ? (
        <text
          x={(shape.start.x + shape.end.x) / 2}
          y={(shape.start.y + shape.end.y) / 2 - 8}
          fill={shape.color}
          fontSize="12"
          fontWeight="700"
          textAnchor="middle"
        >
          {dist}px ({Math.round(r.width)}×{Math.round(r.height)})
        </text>
      ) : null}
    </g>
  );
});

/** Reading guide, crosshair and loupe: they follow the cursor. */
export const LiveGuides = memo(function LiveGuides({
  store,
  readingGuide,
  crosshair,
  loupe,
  loupeFactor,
  loupeRadius,
}: {
  store: LiveStore;
  readingGuide: boolean;
  crosshair: boolean;
  loupe: boolean;
  loupeFactor: number;
  loupeRadius: number;
}) {
  const { cursor } = useLiveGesture(store);
  if (!cursor) return null;
  return (
    <>
      {readingGuide ? (
        <div
          className="recording-tools-reading-guide"
          style={{ top: cursor.y }}
          data-testid="recording-reading-guide"
          aria-hidden="true"
        />
      ) : null}
      {crosshair ? (
        <div className="recording-tools-crosshair" aria-hidden="true">
          <div className="recording-tools-crosshair-h" style={{ top: cursor.y }} />
          <div className="recording-tools-crosshair-v" style={{ left: cursor.x }} />
          <span
            className="recording-tools-crosshair-coords"
            style={{ left: cursor.x + 10, top: cursor.y + 10 }}
          >
            {Math.round(cursor.x)}, {Math.round(cursor.y)}
          </span>
        </div>
      ) : null}
      {loupe ? (
        <div
          className="recording-tools-loupe"
          style={{
            left: cursor.x,
            top: cursor.y,
            width: `${loupeRadius * 2}px`,
            height: `${loupeRadius * 2}px`,
          }}
          data-testid="recording-loupe"
          aria-hidden="true"
        >
          <span>{loupeFactor}× LOUPE</span>
        </div>
      ) : null}
    </>
  );
});

/** DOM inspection highlight tracking the element under the cursor. */
export const LiveDomSnap = memo(function LiveDomSnap({ store }: { store: LiveStore }) {
  const { domHover } = useLiveGesture(store);
  if (!domHover) return null;
  return (
    <div
      className="recording-tools-dom-snap"
      style={{
        left: domHover.rect.x,
        top: domHover.rect.y,
        width: domHover.rect.width,
        height: domHover.rect.height,
      }}
      data-testid="recording-dom-snap"
      aria-hidden="true"
    >
      <span>{domHover.label}</span>
    </div>
  );
});

/** The stroke being drawn and the shape being dragged, above the committed ink. */
export const LiveInk = memo(function LiveInk({
  store,
  tool,
  color,
  strokeWidth,
  strokeStyle,
  arrowStyle,
  highlightBlend,
}: {
  store: LiveStore;
  tool: Tool;
  color: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'glow';
  arrowStyle: RecordingArrowStyle;
  highlightBlend: RecordingHighlightBlend;
}) {
  const { draft, start, end } = useLiveGesture(store);
  const preview: ShapeItem | null =
    start && end && isShapeTool(tool)
      ? {
          id: -1,
          kind: tool,
          start,
          end,
          color,
          width: Math.max(3, Math.round(strokeWidth * 0.35)),
          style: strokeStyle,
          ...(tool === 'arrow' ? { arrowStyle } : {}),
        }
      : null;
  if (!draft && !preview) return null;
  return (
    <svg
      className="recording-tools-ink"
      viewBox={`0 0 ${window.innerWidth} ${window.innerHeight}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      data-testid="recording-ink-live"
    >
      <ArrowHeadMarker id="recording-arrow-head-live" />
      {draft ? <StrokePolyline stroke={draft} highlightBlend={highlightBlend} /> : null}
      {preview ? <ShapeMark shape={preview} markerId="recording-arrow-head-live" /> : null}
    </svg>
  );
});

/** Laser dot, cursor halo and comet trail. */
export const LivePointerFx = memo(function LivePointerFx({
  store,
  laser,
  cursorHalo,
  cometTrail,
  color,
}: {
  store: LiveStore;
  laser: boolean;
  cursorHalo: boolean;
  cometTrail: boolean;
  color: string;
}) {
  const live = useLiveGesture(store);
  return (
    <>
      {laser && live.laser ? (
        <div
          className="recording-tools-laser"
          style={{ left: live.laser.x, top: live.laser.y }}
          data-testid="recording-laser"
          aria-hidden="true"
        />
      ) : null}
      {cursorHalo && live.cursor ? (
        <div
          className="recording-tools-cursor-halo"
          style={
            { left: live.cursor.x, top: live.cursor.y, '--halo-color': color } as CSSProperties
          }
          data-testid="recording-cursor-halo"
          aria-hidden="true"
        />
      ) : null}
      {cometTrail
        ? live.comet.map((pt, i) => (
            <div
              key={i}
              className="recording-tools-comet-dot"
              style={
                {
                  left: pt.x,
                  top: pt.y,
                  opacity: (i + 1) / live.comet.length,
                  transform: `translate(-50%, -50%) scale(${(i + 1) / live.comet.length})`,
                  background: color,
                } as CSSProperties
              }
              aria-hidden="true"
            />
          ))
        : null}
    </>
  );
});

/** The region being dragged for zoom, spotlight, blur, rect and ellipse. */
export const LiveSelection = memo(function LiveSelection({
  store,
  tool,
}: {
  store: LiveStore;
  tool: Tool;
}) {
  const { start, end } = useLiveGesture(store);
  if (!start || !end || !SELECTION_TOOLS.has(tool)) return null;
  const selection = rectBetween(start, end);
  return (
    <div
      className="recording-tools-selection"
      style={{
        left: selection.x,
        top: selection.y,
        width: selection.width,
        height: selection.height,
      }}
      aria-hidden="true"
    />
  );
});
