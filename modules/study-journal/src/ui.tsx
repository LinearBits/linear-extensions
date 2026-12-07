import { useId, type ReactNode, type Ref } from 'react';
import { RotateCw } from 'lucide-react';
import { Button, Callout, cn } from '@linearbits/sdk/ui';

/** Page rhythm that follows the ERP density setting, with Learn-shell fallbacks. */
export const PAGE_PAD = 'p-[var(--hpad,1.5rem)]';
export const SECTION_GAP = 'gap-[var(--erp-section-gap,1rem)]';
export const ITEM_GAP = 'gap-[var(--erp-gap,0.75rem)]';
export const PANEL_PAD = 'p-[var(--erp-panel-pad,1rem)]';

/**
 * A titled page panel: a named region with an h2, so a page's h1 leads straight
 * into its panels. With `headingRef` the heading can take focus, e.g. after a delete.
 */
export function SectionCard({
  title,
  subtitle,
  actions,
  headingRef,
  className,
  children,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly actions?: ReactNode;
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'rounded-2xl border border-edge/80 bg-panel text-ink shadow-sm',
        PANEL_PAD,
        className,
      )}
    >
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2
            ref={headingRef}
            id={headingId}
            tabIndex={headingRef ? -1 : undefined}
            className="rounded text-base font-semibold text-ink"
          >
            {title}
          </h2>
          {subtitle ? <p className="text-xs leading-relaxed text-ink3">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

/**
 * One aligned control row: search at the start, view switches at the end.
 * A sticky toolbar floats as a frosted bar while a long list scrolls under it.
 * Its controls are screen-only, so it does not print.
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
      data-print="hide"
      className={cn(
        'flex flex-wrap items-center',
        ITEM_GAP,
        sticky && 'sticky top-0 z-[2] -mx-2 rounded-xl bg-panel/90 px-2 py-2 backdrop-blur-sm',
      )}
    >
      {start ? (
        <div className="flex min-w-0 flex-[1_1_14rem] flex-wrap items-center gap-x-3 gap-y-2">
          {start}
        </div>
      ) : null}
      {end ? (
        <div className="ms-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">{end}</div>
      ) : null}
    </div>
  );
}

const GRID_COLUMNS = {
  fill: 'grid-cols-[repeat(auto-fill,minmax(min(var(--sj-grid-min),100%),1fr))]',
  fit: 'grid-cols-[repeat(auto-fit,minmax(min(var(--sj-grid-min),100%),1fr))]',
} as const;

/**
 * Responsive card grid: as many `min`-wide columns as fit, one column on a phone.
 * `fit` stretches a short fixed set across the row instead of leaving empty tracks.
 */
export function CardGrid({
  min,
  fit = false,
  as: Tag = 'div',
  children,
}: {
  readonly min: '13rem' | '18rem';
  readonly fit?: boolean;
  readonly as?: 'div' | 'ul';
  readonly children: ReactNode;
}) {
  return (
    <Tag
      className={cn(
        'grid items-stretch',
        min === '13rem' ? '[--sj-grid-min:13rem]' : '[--sj-grid-min:18rem]',
        GRID_COLUMNS[fit ? 'fit' : 'fill'],
        ITEM_GAP,
      )}
    >
      {children}
    </Tag>
  );
}

/** A failed load, said plainly, with the way to try it again. */
export function LoadFailed({
  title,
  hint,
  onRetry,
}: {
  readonly title: string;
  readonly hint: string;
  readonly onRetry: () => void;
}) {
  return (
    <Callout tone="bad" role="alert" title={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">{hint}</span>
        <Button size="sm" onClick={onRetry}>
          <RotateCw className="size-3.5" aria-hidden />
          Try again
        </Button>
      </div>
    </Callout>
  );
}
