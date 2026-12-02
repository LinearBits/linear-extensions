import type { BadgeItem, Point, Rect, ShapeItem, Stroke } from './recordingTypes';

/** Normalizes two drag endpoints into a positive-width/height rectangle. */
export function rectBetween(start: Point, end: Point): Rect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

/** Euclidean distance from `point` to the finite segment `[start, end]`. */
function distanceToSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const factor = lengthSquared
    ? Math.max(
        0,
        Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
      )
    : 0;
  return Math.hypot(point.x - start.x - factor * dx, point.y - start.y - factor * dy);
}

/** True when `point` falls within eraser hit distance of a freehand stroke. */
export function strokeContains(stroke: Stroke, point: Point): boolean {
  return stroke.points.some((part, index) => {
    const next = stroke.points[index + 1] ?? part;
    return distanceToSegment(point, part, next) <= 18;
  });
}

/** True when `point` falls within eraser hit distance of a vector shape. */
export function shapeContains(shape: ShapeItem, point: Point): boolean {
  if (shape.kind === 'line' || shape.kind === 'arrow' || shape.kind === 'measure') {
    return distanceToSegment(point, shape.start, shape.end) <= 18;
  }
  const r = rectBetween(shape.start, shape.end);
  return (
    point.x >= r.x - 14 &&
    point.x <= r.x + r.width + 14 &&
    point.y >= r.y - 14 &&
    point.y <= r.y + r.height + 14
  );
}

/** True when `point` falls near a badge anchor point. */
export function badgeContains(badge: BadgeItem, point: Point): boolean {
  return Math.hypot(point.x - badge.x, point.y - badge.y) <= 28;
}

/** True when `point` lies inside `rect`. */
export function rectContains(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}
