import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { cn } from './cn';

/** Keyboard focus outline for every custom control in the Hub. */
export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70';

/** The dimmed backdrop behind a modal overlay, tinted by the theme's own background. */
export const SCRIM = 'bg-[color:color-mix(in_srgb,var(--bg)_70%,transparent)] backdrop-blur-sm';

/* ------------------------------- Button -------------------------------- */

type ButtonVariant = 'primary' | 'ghost' | 'outline' | 'subtle' | 'danger';
type ButtonSize = 'xs' | 'sm' | 'md';

const BUTTON_BASE = cn(
  'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40',
  FOCUS_RING,
);

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110 shadow-theme-sm',
  outline: 'border border-edge2 bg-panel2 text-ink hover:bg-panelup hover:border-accent/50',
  ghost: 'text-ink2 hover:text-ink hover:bg-panelup',
  subtle: 'bg-panelup text-ink hover:bg-edge2/40',
  danger: 'border border-bad/40 bg-bad/10 text-bad hover:bg-bad/20',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-[11px]',
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-sm',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /**
   * Shows a spinner while an action is in flight. The button keeps focus
   * (`aria-disabled`, `aria-busy`) and ignores clicks, a form's implicit
   * submission included, until it settles.
   */
  loading?: boolean | undefined;
}

const BUSY = 'cursor-progress opacity-60';

function swallow(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
  event.stopPropagation();
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'outline',
    size = 'sm',
    icon: Icon,
    loading = false,
    disabled,
    className,
    children,
    onClick,
    ...rest
  },
  ref,
) {
  const busy = loading && !disabled;
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-busy={loading || undefined}
      className={cn(
        BUTTON_BASE,
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        busy && BUSY,
        className,
      )}
      {...rest}
      {...(busy ? { 'aria-disabled': true } : {})}
      onClick={busy ? swallow : onClick}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
      ) : Icon ? (
        <Icon className="h-3.5 w-3.5" aria-hidden />
      ) : null}
      {children}
    </button>
  );
});

/* ----------------------------- IconButton ------------------------------ */

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  size?: ButtonSize;
  /** Extra classes for the glyph, e.g. `rtl:-scale-x-100` on a directional arrow. */
  iconClassName?: string | undefined;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, active, size = 'sm', className, iconClassName, ...rest },
  ref,
) {
  const dim = size === 'xs' ? 'h-6 w-6' : size === 'md' ? 'h-9 w-9' : 'h-8 w-8';
  return (
    <button
      ref={ref}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'inline-grid place-items-center rounded-lg transition-colors disabled:opacity-40',
        FOCUS_RING,
        dim,
        active ? 'bg-accent/15 text-accent' : 'text-ink2 hover:bg-panelup hover:text-ink',
        className,
      )}
      {...rest}
    >
      <Icon className={cn('h-4 w-4', iconClassName)} aria-hidden />
    </button>
  );
});

/* -------------------------------- Chip --------------------------------- */

export function Chip({
  children,
  tone = 'ink3',
  className,
  style,
}: {
  children: ReactNode;
  tone?: 'good' | 'warn' | 'bad' | 'accent' | 'ink3';
  className?: string;
  style?: React.CSSProperties;
}) {
  const tones: Record<string, string> = {
    good: 'text-good bg-good/10 border-good/25',
    warn: 'text-warn bg-warn/10 border-warn/25',
    bad: 'text-bad bg-bad/10 border-bad/25',
    accent: 'text-accent bg-accent/10 border-accent/25',
    ink3: 'text-ink3 bg-panelup border-edge',
  };
  return (
    <span
      style={style}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-[10px] font-medium leading-tight',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ----------------------------- Segmented ------------------------------- */

export interface SegmentedOption<T extends string> {
  value: T;
  label?: string;
  icon?: LucideIcon;
  title?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
  /** Names the group for assistive tech. */
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border border-edge bg-panel2 p-0.5',
        className,
      )}
      role="group"
      aria-label={label}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title ?? opt.label}
            aria-label={opt.label ? undefined : opt.title}
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex min-h-6 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition-colors motion-reduce:transition-none pointer-coarse:min-h-8',
              FOCUS_RING,
              active ? 'bg-accent/15 text-accent' : 'text-ink2 hover:text-ink',
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- PanelToolbar ----------------------------- */

/**
 * The one aligned control row at the top of a panel: what the panel shows at
 * the start, its view toggles and actions at the end. It sits outside the
 * panel's scroller, so it stays in reach however long the content runs.
 */
export function PanelToolbar({
  label,
  start,
  end,
  className,
}: {
  /** Names the control group for assistive tech. */
  label: string;
  start?: ReactNode;
  end?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex min-h-11 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-edge px-(--hub-pad) py-2',
        className,
      )}
    >
      {start && (
        <div className="flex min-w-0 flex-[1_1_12rem] flex-wrap items-center gap-2">{start}</div>
      )}
      {end && <div className="ms-auto flex flex-wrap items-center justify-end gap-2">{end}</div>}
    </div>
  );
}

/* -------------------------------- Dot ---------------------------------- */

export function Dot({ tone, pulse }: { tone: 'good' | 'warn' | 'bad' | 'ink3'; pulse?: boolean }) {
  const map = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', ink3: 'bg-ink3' };
  return (
    <span className="relative inline-flex h-2 w-2">
      {pulse && (
        <span
          className={cn(
            'absolute inset-0 rounded-full opacity-60 animate-pulse-dot motion-reduce:animate-none',
            map[tone],
          )}
        />
      )}
      <span className={cn('relative inline-flex h-2 w-2 rounded-full', map[tone])} />
    </span>
  );
}

/* ------------------------------- Spinner ------------------------------- */

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-xs text-ink2">
      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
      {label}
    </div>
  );
}

/* -------------------------------- Kbd ---------------------------------- */

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.4em] items-center justify-center rounded border border-edge bg-panel2 px-1 py-px font-mono text-[10px] text-ink2">
      {children}
    </kbd>
  );
}

/* ----------------------------- EmptyState ------------------------------ */

export function EmptyState({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl border border-edge bg-panel2 text-ink3">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <p className="text-sm font-medium text-ink2">{title}</p>
      {hint && <p className="max-w-xs text-xs text-ink3">{hint}</p>}
      {children}
    </div>
  );
}
