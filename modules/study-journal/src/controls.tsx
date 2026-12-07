import { useEffect, useId, useRef, type RefObject } from 'react';
import { Search, type LucideIcon } from 'lucide-react';
import { cn, focusRing, INPUT_CLS } from '@linearbits/sdk/ui';

/** Accessible on/off switch with its label (and optional hint) beside the track. */
export function JournalSwitch({
  label,
  hint,
  checked,
  onChange,
  className,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly className?: string;
}) {
  const hintId = useId();
  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? hintId : undefined}
        onClick={() => onChange(!checked)}
        className={cn(
          focusRing,
          'inline-flex min-h-9 items-center gap-2.5 rounded-lg text-start text-sm text-ink',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors motion-reduce:transition-none',
            checked ? 'border-transparent bg-[var(--accent)]' : 'border-edge bg-panel2',
          )}
        >
          <span
            className={cn(
              'inline-block size-3.5 rounded-full shadow transition-transform motion-reduce:transition-none',
              checked
                ? 'translate-x-[1.1rem] bg-[var(--accent-contrast)] rtl:-translate-x-[1.1rem]'
                : 'translate-x-0.5 bg-ink3 rtl:-translate-x-0.5',
            )}
          />
        </span>
        {label}
      </button>
      {hint ? (
        <p id={hintId} className="ps-[2.875rem] text-xs text-ink3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface ViewOption<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly icon: LucideIcon;
}

/** Icon segments that switch between presentations of the same entries. */
export function ViewToggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly ViewOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-panel2 p-0.5">
      {options.map(({ id, label: optionLabel, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          aria-label={optionLabel}
          title={optionLabel}
          onClick={() => onChange(id)}
          className={cn(
            focusRing,
            'inline-flex size-8 items-center justify-center rounded-md transition-colors motion-reduce:transition-none',
            id === value ? 'bg-panel text-ink shadow-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** Keys typed into a field or a dialog belong to it, not to the page. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"],[role="alertdialog"]') !== null
  );
}

const CONTROL =
  'button,a[href],summary,[role="button"],[role="link"],[role="tab"],[role="switch"],[role="checkbox"],[role="radio"],[role="option"],[role="menuitem"]';

/**
 * A modal holds the keys: an `aria-modal` dialog, a native `<dialog>` opened with
 * `showModal()`, or an open ERP toolbar popup.
 */
function isBehindModal(): boolean {
  if (document.querySelector('[aria-modal="true"],[data-erp-popup]')) return true;
  return Array.from(document.querySelectorAll('dialog[open]')).some((dialog) => {
    try {
      return dialog.matches(':modal');
    } catch {
      return true;
    }
  });
}

/** Enter and Space on a focused control activate that control. */
function isControlActivation(event: KeyboardEvent): boolean {
  return (
    (event.key === 'Enter' || event.key === ' ') &&
    event.target instanceof HTMLElement &&
    event.target.closest(CONTROL) !== null
  );
}

/**
 * Single-key page shortcuts, matched by `event.key`. They never fire while typing,
 * inside or behind a dialog or popup, with a modifier held, or when Enter or Space
 * would activate a focused control; a handler that returns `false` leaves the key alone.
 */
export function usePageKeys(
  handlers: Readonly<Record<string, () => void | false>>,
  enabled = true,
): void {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target) || isControlActivation(event)) return;
      if (isBehindModal()) return;
      const run = latest.current[event.key];
      if (run && run() !== false) event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** The page's search box: "/" anywhere outside a field jumps to it. */
export function SearchField({
  inputRef,
  value,
  onChange,
  label,
  placeholder,
  className,
}: {
  /** Lets the page return focus here, e.g. after clearing a search that matched nothing. */
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly placeholder?: string;
  readonly className?: string;
}) {
  const ownRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? ownRef;
  usePageKeys({ '/': () => ref.current?.focus() });

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink3"
      />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        aria-keyshortcuts="/"
        placeholder={placeholder ?? label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(INPUT_CLS, 'shared-text-input ps-8 pe-8')}
      />
      {value ? null : (
        <kbd
          aria-hidden
          className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 rounded border border-b-2 border-edge bg-panel2 px-1 font-mono text-[0.7rem] text-ink2"
        >
          /
        </kbd>
      )}
    </div>
  );
}
