import type { Dispatch, MutableRefObject, PointerEvent as ReactPointerEvent, SetStateAction } from 'react';
import type {
  RecordingArrowStyle,
  RecordingCalloutSize,
  RecordingCalloutTheme,
  RecordingStrokeStyle,
} from '../useRecordingToolsRemote';
import type { LiveStore } from './liveStore';
import {
  badgeContains,
  rectBetween,
  rectContains,
  shapeContains,
  strokeContains,
} from './recordingGeometry';
import {
  CIRCLED_NUMBERS,
  EMPTY_VISUAL,
  commitVisual,
  type BadgeItem,
  type Point,
  type ShapeItem,
  type Stroke,
  type Tool,
  type VisualHistory,
  type VisualState,
} from './recordingTypes';

interface UseRecordingPointerDrawingArgs {
  tool: Tool;
  color: string;
  strokeWidth: number;
  strokeStyle: RecordingStrokeStyle;
  activeStamp: string;
  calloutText: string;
  calloutSize: RecordingCalloutSize;
  calloutTheme: RecordingCalloutTheme;
  vanishDuration: number;
  arrowStyle: RecordingArrowStyle;
  zoom: VisualState['zoom'];
  live: LiveStore;
  history: VisualHistory;
  nextStrokeId: MutableRefObject<number>;
  eraseBefore: MutableRefObject<VisualState | null>;
  activePointerId: MutableRefObject<number | null>;
  finishErase: () => void;
  setTool: Dispatch<SetStateAction<Tool>>;
  setHistory: Dispatch<SetStateAction<VisualHistory>>;
  setVanishingStrokes: Dispatch<SetStateAction<Array<Stroke & { expiresAt: number }>>>;
}

/** Handles pointer drawing, shapes, callouts, stamps, step badges, eraser, blur, spotlight, and zoom gestures. */
export function useRecordingPointerDrawing({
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
  finishErase,
  setTool,
  setHistory,
  setVanishingStrokes,
}: UseRecordingPointerDrawingArgs) {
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

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== activePointerId.current) return;
    activePointerId.current = null;
    const before = eraseBefore.current;
    eraseBefore.current = null;
    if (before) setHistory((current) => ({ ...current, present: before }));
    live.set({ draft: null, start: null, end: null });
  };

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
