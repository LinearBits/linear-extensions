import { useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlatformHost } from '@linearbits/sdk';
import { cn, useModuleScreen } from '@linearbits/sdk/ui';

/**
 * Spacing that follows the ERP density setting when the workbench runs as an ERP page
 * and falls back to the Studio drawer and Canvas panel rhythm everywhere else.
 */
export const SECTION_GAP = 'gap-[var(--erp-section-gap,0.75rem)]';
export const ITEM_GAP = 'gap-[var(--erp-gap,0.75rem)]';
export const PANEL_PAD = 'p-[var(--erp-panel-pad,1rem)]';

type HeadingLevel = 1 | 2 | 3 | 4 | 5;

/**
 * The level of a heading the Workbench draws at `level` in Studio drawers and
 * Canvas panels. On its own module page the Workbench title is the page's h1,
 * so every heading under it moves up one level.
 */
export function useHeadingLevel(level: 3 | 4 | 5): HeadingLevel {
  return useModuleScreen() === null ? level : ((level - 1) as HeadingLevel);
}

/** A presentation choice the learner made, remembered in this module's local state. */
export function usePref(
  key: string,
  fallback: boolean,
): readonly [boolean, (next: boolean) => void];
export function usePref<T extends string>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): readonly [T, (next: T) => void];
export function usePref<T extends string | boolean>(
  key: string,
  fallback: T,
  allowed?: readonly T[],
): readonly [T, (next: T) => void] {
  const { state } = usePlatformHost();
  const [value, setValue] = useState<T>(() => {
    const stored = state.getLocal<unknown>(key, fallback);
    const valid = typeof stored === typeof fallback && (!allowed || allowed.includes(stored as T));
    return valid ? (stored as T) : fallback;
  });
  const update = useCallback(
    (next: T) => {
      setValue(next);
      state.setLocal(key, next);
    },
    [state, key],
  );
  return [value, update];
}

/**
 * One aligned control row: scope and filters at the start, view switches at the end.
 * A sticky toolbar floats as a frosted bar while a long list scrolls under it.
 */
export function Toolbar({
  label,
  start,
  end,
  sticky = false,
}: {
  readonly label: string;
  readonly start?: ReactNode;
  readonly end?: ReactNode;
  readonly sticky?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex flex-wrap items-end',
        ITEM_GAP,
        sticky && 'sticky top-0 z-[2] rounded-xl bg-panel/90 px-2 py-2 backdrop-blur-sm',
      )}
    >
      {start ? (
        <div className="flex min-w-0 flex-[1_1_16rem] flex-wrap items-end gap-x-3 gap-y-2">
          {start}
        </div>
      ) : null}
      {end ? (
        <div className="ms-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">{end}</div>
      ) : null}
    </div>
  );
}

/**
 * Responsive card grid: as many `min`-wide columns as fit, one column in narrow panels.
 * `fit` stretches a short fixed set across the row instead of leaving empty tracks.
 */
export function CardGrid({
  min = '18rem',
  fit = false,
  as: Tag = 'div',
  children,
}: {
  readonly min?: string;
  readonly fit?: boolean;
  readonly as?: 'div' | 'ul';
  readonly children: ReactNode;
}) {
  return (
    <Tag
      style={{ '--cw-grid-min': min } as CSSProperties}
      className={cn(
        'grid min-w-0 items-stretch [&>*]:min-w-0',
        fit
          ? 'grid-cols-[repeat(auto-fit,minmax(min(var(--cw-grid-min),100%),1fr))]'
          : 'grid-cols-[repeat(auto-fill,minmax(min(var(--cw-grid-min),100%),1fr))]',
        ITEM_GAP,
      )}
    >
      {children}
    </Tag>
  );
}

/** Two blocks side by side once their container is wide enough; stacked in narrow panels. */
export function Columns({
  from,
  children,
}: {
  readonly from: 'md' | '2xl';
  readonly children: ReactNode;
}) {
  return (
    <div className="@container">
      <div className={cn('grid', ITEM_GAP, from === 'md' ? '@md:grid-cols-2' : '@2xl:grid-cols-2')}>
        {children}
      </div>
    </div>
  );
}
