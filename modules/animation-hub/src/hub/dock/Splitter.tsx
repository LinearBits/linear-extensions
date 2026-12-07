import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { createAnimationFrameScheduler } from '@linearbits/shared/ui/animationFrameScheduler';
import { cn } from '../ui/cn';

/**
 * A draggable resize handle. Reports an absolute new value derived from the
 * pointer delta so the parent stays the single source of truth. Also keyboard
 * operable (arrow keys nudge by `step`).
 */
export function Splitter({
  axis,
  value,
  onChange,
  invert = false,
  step = 16,
  label,
  min,
  max,
}: {
  axis: 'x' | 'y';
  value: number;
  onChange: (next: number) => void;
  invert?: boolean;
  step?: number;
  label: string;
  min?: number;
  max?: number;
}) {
  const start = useRef({ pointer: 0, value: 0 });
  // Pointer moves outpace frames; each onChange re-renders the whole dock, so coalesce to one per frame.
  const pending = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const frame = useRef<ReturnType<typeof createAnimationFrameScheduler> | null>(null);
  useEffect(() => {
    const scheduler = createAnimationFrameScheduler(() => {
      if (pending.current === null) return;
      const next = pending.current;
      pending.current = null;
      onChangeRef.current(next);
    });
    frame.current = scheduler;
    return () => {
      scheduler.cancel();
      frame.current = null;
    };
  }, []);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      start.current = { pointer: axis === 'x' ? e.clientX : e.clientY, value };
    },
    [axis, value],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!(e.target as HTMLElement).hasPointerCapture?.(e.pointerId)) return;
      const now = axis === 'x' ? e.clientX : e.clientY;
      const delta = (now - start.current.pointer) * (invert ? -1 : 1);
      pending.current = start.current.value + delta;
      frame.current?.schedule();
    },
    [axis, invert],
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const dir =
        axis === 'x'
          ? e.key === 'ArrowLeft'
            ? -1
            : e.key === 'ArrowRight'
              ? 1
              : 0
          : e.key === 'ArrowUp'
            ? -1
            : e.key === 'ArrowDown'
              ? 1
              : 0;
      if (!dir) return;
      e.preventDefault();
      pending.current = null; // a queued drag frame must not overwrite the key step
      onChange(value + dir * step * (invert ? -1 : 1));
    },
    [axis, invert, onChange, step, value],
  );

  return (
    <div
      role="separator"
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      className={cn(
        'group relative z-10 shrink-0 touch-none bg-transparent transition-colors',
        axis === 'x' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize',
        'hover:bg-accent/40 focus-visible:bg-accent/60 focus-visible:outline-none',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute bg-edge transition-colors group-hover:bg-accent/50',
          axis === 'x' ? 'inset-y-0 start-0 w-px' : 'inset-x-0 top-0 h-px',
        )}
      />
    </div>
  );
}
