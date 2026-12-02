import type {
  RecordingArrowStyle,
  RecordingStrokeStyle,
  RecordingTool,
} from '../useRecordingToolsRemote';

export type Tool = RecordingTool;
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

export type Stroke = {
  id: number;
  points: Point[];
  color: string;
  width?: number;
  style?: RecordingStrokeStyle;
  isPen?: boolean;
};

export type ShapeKind = 'arrow' | 'rect' | 'ellipse' | 'line' | 'measure';

export type ShapeItem = {
  id: number;
  kind: ShapeKind;
  start: Point;
  end: Point;
  color: string;
  width: number;
  style: RecordingStrokeStyle;
  arrowStyle?: RecordingArrowStyle;
};

export type BadgeItem = {
  id: number;
  kind: 'step' | 'text' | 'stamp';
  x: number;
  y: number;
  label: string;
  /** A step badge's number; the next step continues from the highest one on screen. */
  step?: number;
  color: string;
  size?: 'standard' | 'large' | 'display';
  theme?: 'dark' | 'accent' | 'outline';
};

export type Zoom = { x: number; y: number; scale: number };

export type VisualState = {
  strokes: Stroke[];
  shapes: ShapeItem[];
  badges: BadgeItem[];
  blurs: Rect[];
  spotlight: Rect | null;
  zoom: Zoom | null;
};

export type VisualHistory = { past: VisualState[]; present: VisualState; future: VisualState[] };
export type ToolsTab = 'draw' | 'optics' | 'dom' | 'boards' | 'timers';
export type AgendaItem = { text: string; done: boolean };

export const EMPTY_VISUAL: VisualState = {
  strokes: [],
  shapes: [],
  badges: [],
  blurs: [],
  spotlight: null,
  zoom: null,
};

export const CIRCLED_NUMBERS = [
  '①',
  '②',
  '③',
  '④',
  '⑤',
  '⑥',
  '⑦',
  '⑧',
  '⑨',
  '⑩',
  '⑪',
  '⑫',
  '⑬',
  '⑭',
  '⑮',
  '⑯',
  '⑰',
  '⑱',
  '⑲',
  '⑳',
];

const SHAPE_TOOLS: ReadonlySet<Tool> = new Set(['arrow', 'rect', 'ellipse', 'line', 'measure']);

export const SELECTION_TOOLS: ReadonlySet<Tool> = new Set([
  'zoom',
  'spotlight',
  'blur',
  'rect',
  'ellipse',
]);

export function isShapeTool(tool: Tool): tool is ShapeKind {
  return SHAPE_TOOLS.has(tool);
}

/** Shallow reference comparison across visual annotation slices. */
export function sameVisual(a: VisualState, b: VisualState): boolean {
  return (
    a.strokes === b.strokes &&
    a.shapes === b.shapes &&
    a.badges === b.badges &&
    a.blurs === b.blurs &&
    a.spotlight === b.spotlight &&
    a.zoom === b.zoom
  );
}

/** Pushes `next` onto the undo ring buffer when any visual slice changes. */
export function commitVisual(history: VisualHistory, next: VisualState): VisualHistory {
  if (sameVisual(history.present, next)) return history;
  return {
    past: [...history.past.slice(-49), history.present],
    present: next,
    future: [],
  };
}

/** Formats presenter timer seconds as `MM:SS`. */
export function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** True when the keyboard event target is inside an editable control or input. */
export function isEditable(event: KeyboardEvent): boolean {
  return event.composedPath().some((target) => {
    if (!(target instanceof Element)) return false;
    return (
      (target instanceof HTMLElement && target.isContentEditable) ||
      Boolean(target.closest('input, textarea, select, [role="textbox"]'))
    );
  });
}
