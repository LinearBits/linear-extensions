import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import { IconButton } from './primitives';
import { cn } from './cn';
import { createAnimationFrameScheduler } from '@linearbits/shared/ui/animationFrameScheduler';

const MENU_ITEMS =
  '[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled), [role="menuitemradio"]:not(:disabled)';

const ITEM =
  'flex w-full items-center rounded-lg px-2 py-1.5 text-start text-xs transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40';

function menuItems(panel: HTMLElement | null): HTMLElement[] {
  return panel ? Array.from(panel.querySelectorAll<HTMLElement>(MENU_ITEMS)) : [];
}

function firstItem(panel: HTMLElement | null): HTMLElement | undefined {
  return menuItems(panel)[0];
}

/** Lightweight click-away dropdown. Renders its own icon trigger. */
export function Menu({
  icon,
  label,
  align = 'start',
  width = 214,
  children,
}: {
  icon: LucideIcon;
  label: string;
  align?: 'start' | 'end';
  width?: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const anchor = triggerRef.current ?? wrap.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const w = Math.min(window.innerWidth * 0.9, width);
    let left = align === 'end' ? rect.right - w : rect.left;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    const top = Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 16));
    setStyle((prev) =>
      prev && prev.top === top && prev.left === left && prev.width === w
        ? prev
        : { top, left, width: w },
    );
  }, [align, width]);

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    updatePosition();
    // Capture-phase scroll fires for every scroller on the page; measure once per frame.
    const frame = createAnimationFrameScheduler(updatePosition);
    window.addEventListener('resize', frame.schedule, { passive: true });
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    return () => {
      frame.cancel();
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', frame.schedule, { capture: true });
    };
  }, [open, updatePosition]);

  const dismissedByPointerRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    dismissedByPointerRef.current = false;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrap.current?.contains(t) || panelRef.current?.contains(t)) return;
      dismissedByPointerRef.current = true;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissedByPointerRef.current = false;
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleToggle = useCallback(() => setOpen((o) => !o), []);

  const triggerProps = useMemo(
    () => ({
      ref: triggerRef,
      onClick: handleToggle,
      'aria-haspopup': 'menu' as const,
      'aria-expanded': open,
      'aria-pressed': undefined,
    }),
    [handleToggle, open],
  );

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    return () => {
      if (dismissedByPointerRef.current) return;
      // Hand focus back only when it was inside the menu (Escape, item pick). A
      // click-away onto another control keeps focus where the user put it.
      const focused = document.activeElement;
      if (!focused || focused === document.body || panel?.contains(focused)) {
        trigger?.focus();
      }
    };
  }, [open]);

  // Move focus into the menu so arrow keys work straight away — once it is
  // positioned, because an `invisible` panel cannot take focus.
  const positioned = style !== null;
  useEffect(() => {
    if (open && positioned) firstItem(panelRef.current)?.focus();
  }, [open, positioned]);

  const onMenuKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = menuItems(panelRef.current);
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length;
    else if (event.key === 'ArrowUp')
      next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  }, []);

  return (
    <div ref={wrap} className="relative">
      <IconButton icon={icon} label={label} active={open} {...triggerProps} />
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label={label}
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest?.('[role="menuitem"]:not(:disabled)')) {
                setOpen(false);
              }
            }}
            onKeyDown={onMenuKeyDown}
            style={style ?? undefined}
            className={cn(
              'fixed z-[80] max-h-[60vh] overflow-auto rounded-xl border border-edge bg-panel p-1 shadow-theme-lg animate-fade-in motion-reduce:animate-none',
              !style && 'invisible',
            )}
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function MenuItem({
  icon: Icon,
  children,
  onClick,
  hint,
  danger,
  disabled,
  iconClassName,
}: {
  icon?: LucideIcon;
  children: ReactNode;
  onClick?: () => void;
  hint?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** Extra classes for the glyph, e.g. `rtl:-scale-x-100` on a directional arrow. */
  iconClassName?: string | undefined;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        ITEM,
        'gap-2',
        danger
          ? 'text-bad hover:bg-bad/10 focus-visible:bg-bad/10'
          : 'text-ink2 hover:bg-panelup hover:text-ink focus-visible:bg-panelup focus-visible:text-ink',
      )}
    >
      {Icon && <Icon className={cn('h-3.5 w-3.5 shrink-0', iconClassName)} aria-hidden />}
      <span className="truncate">{children}</span>
      {hint != null && <span className="ms-auto ps-2 text-ink3">{hint}</span>}
    </button>
  );
}

const CHOICE =
  'gap-2.5 text-ink2 hover:bg-panelup hover:text-ink focus-visible:bg-panelup focus-visible:text-ink';

function ChoiceLabel({ hint, children }: { hint: ReactNode; children: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate">{children}</span>
      {hint != null && <span className="block truncate text-[10px] text-ink3">{hint}</span>}
    </span>
  );
}

/** A remembered on/off choice; it keeps the menu open so several can be flipped. */
export function MenuToggle({
  checked,
  onChange,
  children,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(ITEM, CHOICE)}
    >
      <ChoiceLabel hint={hint}>{children}</ChoiceLabel>
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-4 w-7 shrink-0 rounded-full border transition-colors motion-reduce:transition-none',
          checked ? 'border-transparent bg-accent' : 'border-edge2 bg-panel2',
        )}
      >
        <span
          className={cn(
            'absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full shadow-theme-sm transition-[inset-inline-start] motion-reduce:transition-none',
            checked ? 'start-3.5 bg-accent-ink' : 'start-px bg-ink3',
          )}
        />
      </span>
    </button>
  );
}

/** One of a set of exclusive choices (density, sort); it keeps the menu open too. */
export function MenuRadio({
  checked,
  onSelect,
  children,
  hint,
}: {
  checked: boolean;
  onSelect: () => void;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(ITEM, CHOICE, checked && 'text-ink')}
    >
      <ChoiceLabel hint={hint}>{children}</ChoiceLabel>
      <span
        aria-hidden
        className={cn(
          'grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border',
          checked ? 'border-accent' : 'border-edge2',
        )}
      >
        {checked && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
      </span>
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink3">
      {children}
    </div>
  );
}

export function MenuSep() {
  return <div className="my-1 h-px bg-edge" />;
}
