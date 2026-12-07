import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CornerDownLeft,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sun,
  PanelLeft,
  UploadCloud,
  type LucideIcon,
} from 'lucide-react';
import { useHub } from '../model/HubProvider';
import { matchesQuery } from '../model/selectors';
import { tierMeta } from '../model/tierMeta';
import { useResetLayout } from '../dock/useResetLayout';
import { SCRIM } from '../ui/primitives';
import { cn } from '../ui/cn';
import type { ThemeName } from '../model/useTheme';

interface Item {
  key: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  theme,
  onToggleTheme,
  onToggleSidebar,
}: {
  open: boolean;
  onClose: () => void;
  theme: ThemeName;
  onToggleTheme: () => void;
  /** Collapses the docked sidebar, or opens the filter drawer on a phone. */
  onToggleSidebar: () => void;
}) {
  const { animations, select, reload, save, selectedId, dirty, publish, building, serverStatus } =
    useHub();
  const resetLayout = useResetLayout();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const restore = document.activeElement as HTMLElement | null;
    const inputEl = inputRef.current;
    const listEl = listRef.current;
    setQ('');
    setActive(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      const current = document.activeElement;
      const insidePalette =
        !current ||
        current === document.body ||
        current === inputEl ||
        Boolean(listEl?.contains(current));
      if (insidePalette) {
        restore?.focus?.();
      }
    };
  }, [open]);

  const actions = useMemo<Item[]>(() => {
    const list: Item[] = [
      { key: 'reload', icon: RefreshCw, label: 'Reload catalog', run: () => void reload() },
      {
        key: 'theme',
        icon: theme === 'dark' ? Sun : Moon,
        label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`,
        run: onToggleTheme,
      },
      {
        key: 'reset',
        icon: RotateCcw,
        label: 'Reset layout',
        run: resetLayout,
      },
      {
        key: 'sidebar',
        icon: PanelLeft,
        label: 'Toggle sidebar',
        run: onToggleSidebar,
      },
    ];
    if (!building && serverStatus === 'online')
      list.push({
        key: 'publish',
        icon: UploadCloud,
        label: 'Rebuild animation catalog',
        run: () => void publish(),
      });
    if (selectedId && dirty && serverStatus === 'online')
      list.unshift({
        key: 'save',
        icon: Save,
        label: `Save ${selectedId}`,
        run: () => void save(),
      });
    return list;
  }, [
    reload,
    theme,
    onToggleTheme,
    onToggleSidebar,
    resetLayout,
    selectedId,
    dirty,
    save,
    publish,
    building,
    serverStatus,
  ]);

  const items = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase();
    const matchedActions = actions.filter((a) => !needle || a.label.toLowerCase().includes(needle));
    const anims: Item[] = (
      needle ? animations.filter((a) => matchesQuery(a, needle)) : animations.slice(0, 6)
    )
      .slice(0, 8)
      .map((a) => {
        const meta = tierMeta(a.tier);
        return {
          key: `anim:${a.id}`,
          icon: meta.icon,
          label: a.title,
          hint: a.id,
          run: () => select(a.id),
        };
      });
    return [...matchedActions, ...anims];
  }, [q, actions, animations, select]);

  // Actions come and go (Save appears once the buffer is dirty); keep the
  // highlight on a real row so Enter never resolves to nothing.
  useEffect(() => {
    setActive((i) => Math.min(i, Math.max(0, items.length - 1)));
  }, [items.length]);
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const run = (item: Item | undefined) => {
    if (!item) return;
    item.run();
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, Math.max(0, items.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      run(items[active]);
    } else if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'Tab') {
      // Trap focus — the palette is modal; keep it on the input.
      e.preventDefault();
    }
  };

  const activeId = items[active] ? `cmdk-opt-${items[active].key}` : undefined;

  return (
    <div
      className={cn(
        'fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh] animate-fade-in motion-reduce:animate-none',
        SCRIM,
      )}
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-edge2 bg-panel shadow-theme-lg"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-edge px-3">
          <Search className="h-4 w-4 text-ink3" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={true}
            aria-controls="cmdk-list"
            aria-activedescendant={activeId}
            aria-label="Run a command or jump to an animation"
            autoComplete="off"
            spellCheck={false}
            placeholder="Run a command or jump to an animation…"
            className="h-12 w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink3"
          />
        </div>
        <div
          id="cmdk-list"
          role="listbox"
          ref={listRef}
          className="max-h-[52vh] overflow-auto p-1.5"
        >
          {items.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-ink3">No matches</div>
          ) : (
            items.map((item, i) => {
              const Icon = item.icon;
              const isActive = i === active;
              return (
                <button
                  key={item.key}
                  id={`cmdk-opt-${item.key}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-active={isActive}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => run(item)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm transition-colors',
                    isActive ? 'bg-accent/15 text-ink' : 'text-ink2 hover:bg-panelup',
                  )}
                >
                  <Icon
                    className={cn('h-4 w-4 shrink-0', isActive ? 'text-accent' : 'text-ink3')}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && (
                    <span className="shrink-0 truncate font-mono text-[10px] text-ink3">
                      {item.hint}
                    </span>
                  )}
                  {isActive && (
                    <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
