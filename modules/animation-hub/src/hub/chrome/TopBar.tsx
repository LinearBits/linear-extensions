import {
  LayoutTemplate,
  KeyRound,
  MoreHorizontal,
  Moon,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sun,
  UploadCloud,
  X,
} from 'lucide-react';
import { useState, type RefObject } from 'react';
import { useHub } from '../model/HubProvider';
import { useDock } from '../dock/DockProvider';
import { useClosedPanels } from '../dock/useClosedPanels';
import { useResetLayout } from '../dock/useResetLayout';
import { SLOT_LABELS, type SlotId } from '../dock/dockTypes';
import { Button, FOCUS_RING, IconButton, Kbd } from '../ui/primitives';
import { Menu, MenuItem, MenuLabel, MenuRadio, MenuSep, MenuToggle } from '../ui/Menu';
import { DENSITIES, DENSITY_LABELS, useHubDensity } from '../ui/density';
import { cn } from '../ui/cn';
import type { ThemeName } from '../model/useTheme';

const SIDE_SLOTS: readonly SlotId[] = ['right', 'bottom'];

function BrandMark() {
  return (
    <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/15 text-accent">
      <svg
        viewBox="0 0 24 24"
        width={18}
        height={18}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M3 12 Q7 4 11 12 T19 12" />
        <circle cx="21" cy="12" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export function TopBar({
  searchRef,
  onOpenPalette,
  onToggleSidebar,
  mobileSidebarOpen,
  theme,
  onToggleTheme,
}: {
  searchRef: RefObject<HTMLInputElement | null>;
  onOpenPalette: () => void;
  onToggleSidebar: () => void;
  mobileSidebarOpen: boolean;
  theme: ThemeName;
  onToggleTheme: () => void;
}) {
  const {
    filters,
    setQuery,
    reload,
    loading,
    save,
    saving,
    dirty,
    selectedId,
    publish,
    building,
    serverStatus,
    connectAuthoring,
  } = useHub();
  const { dock, dispatch } = useDock();
  const addable = useClosedPanels();
  const [density, setDensity] = useHubDensity();
  const resetLayout = useResetLayout();
  const [connecting, setConnecting] = useState(false);
  const dockedSlots = SIDE_SLOTS.filter((slot) => dock.slots[slot].panels.length > 0);
  const online = serverStatus === 'online';
  const canSave = !!selectedId && dirty && online;
  const canRebuild = !building && online;

  const connect = async () => {
    if (connecting) return;
    setConnecting(true);
    try {
      await connectAuthoring();
    } finally {
      setConnecting(false);
    }
  };

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-edge bg-panel px-3 py-2 sm:h-13 sm:flex-nowrap sm:gap-4 sm:px-4 sm:py-0">
      {/* brand + sidebar toggle */}
      <div className="order-1 flex items-center gap-2">
        <IconButton
          icon={PanelLeft}
          label={mobileSidebarOpen ? 'Close filters' : 'Open filters'}
          active={mobileSidebarOpen}
          aria-pressed={undefined}
          aria-haspopup="dialog"
          aria-expanded={mobileSidebarOpen}
          className="sm:hidden"
          onClick={onToggleSidebar}
        />
        <IconButton
          icon={PanelLeft}
          label="Toggle sidebar (⌘B)"
          active={!dock.sidebarCollapsed}
          aria-keyshortcuts="Meta+B Control+B"
          className="hidden sm:inline-flex"
          onClick={onToggleSidebar}
        />
        <div className="hidden sm:block">
          <BrandMark />
        </div>
        <div className="hidden leading-none sm:block">
          <div className="text-sm font-semibold tracking-tight text-ink">Animation Hub</div>
          <div className="text-[10px] text-ink3">Linear Animations studio</div>
        </div>
        <span className="text-sm font-semibold text-ink sm:hidden">Animation Hub</span>
      </div>

      {/* search */}
      <div className="order-3 flex w-full items-center sm:order-2 sm:mx-auto sm:max-w-xl">
        <div className="group relative w-full">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            ref={searchRef}
            type="search"
            value={filters.query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filters.query) {
                e.preventDefault();
                setQuery('');
              }
            }}
            aria-label="Search animations"
            aria-keyshortcuts="/"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search animations by name, id, tag…"
            className="h-9 w-full rounded-lg border border-edge bg-bg ps-9 pe-20 text-sm text-ink outline-none transition-colors placeholder:text-ink3 focus:border-accent/60 focus:ring-2 focus:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="absolute end-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {filters.query ? (
              <IconButton icon={X} label="Clear search" size="xs" onClick={() => setQuery('')} />
            ) : (
              <span className="hidden sm:inline-flex" title="Press / to search" aria-hidden>
                <Kbd>/</Kbd>
              </span>
            )}
            <button
              type="button"
              onClick={onOpenPalette}
              title="Command palette"
              aria-label="Open command palette"
              aria-keyshortcuts="Meta+K Control+K"
              className={cn('hidden items-center gap-0.5 rounded sm:flex', FOCUS_RING)}
            >
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </button>
          </div>
        </div>
      </div>

      {/* actions */}
      <div className="order-2 ms-auto flex items-center gap-1 sm:order-3 sm:ms-0">
        <IconButton
          icon={RefreshCw}
          label="Reload catalog"
          onClick={() => void reload()}
          aria-busy={loading}
          className={cn(loading && 'animate-spin motion-reduce:animate-none')}
        />
        {!online && (
          <Button
            size="sm"
            variant="outline"
            icon={KeyRound}
            className="hidden sm:inline-flex"
            onClick={() => void connect()}
            loading={connecting}
          >
            Connect authoring
          </Button>
        )}
        <Button
          size="sm"
          variant={dirty ? 'primary' : 'outline'}
          icon={Save}
          className="hidden sm:inline-flex"
          onClick={() => void save()}
          loading={saving}
          disabled={!canSave}
          aria-keyshortcuts="Meta+S Control+S"
        >
          Save
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={UploadCloud}
          className="hidden sm:inline-flex"
          onClick={() => void publish()}
          loading={building}
          disabled={!online}
          title="Rebuild the animation catalog so new and renamed animations appear"
        >
          Rebuild
        </Button>

        <div className="sm:hidden">
          <Menu icon={MoreHorizontal} label="Authoring actions" align="end">
            <MenuLabel>Authoring</MenuLabel>
            {!online && (
              <MenuItem icon={KeyRound} disabled={connecting} onClick={() => void connect()}>
                Connect authoring
              </MenuItem>
            )}
            <MenuItem icon={Save} disabled={!canSave || saving} onClick={() => void save()}>
              Save
            </MenuItem>
            <MenuItem icon={UploadCloud} disabled={!canRebuild} onClick={() => void publish()}>
              Rebuild catalog
            </MenuItem>
          </Menu>
        </div>

        <Menu icon={LayoutTemplate} label="Layout" align="end" width={232}>
          {dockedSlots.length > 0 && (
            <>
              <MenuLabel>Layout</MenuLabel>
              {dockedSlots.map((slot) => (
                <MenuToggle
                  key={slot}
                  checked={!dock.slots[slot].collapsed}
                  onChange={() => dispatch({ type: 'toggleCollapse', slot })}
                >
                  Show {SLOT_LABELS[slot].toLowerCase()}
                </MenuToggle>
              ))}
              <MenuSep />
            </>
          )}
          <MenuLabel>Density</MenuLabel>
          {DENSITIES.map((option) => (
            <MenuRadio
              key={option}
              checked={density === option}
              onSelect={() => setDensity(option)}
            >
              {DENSITY_LABELS[option]}
            </MenuRadio>
          ))}
          <MenuSep />
          <MenuItem icon={RotateCcw} onClick={resetLayout}>
            Reset layout
          </MenuItem>
          {addable.length > 0 && (
            <>
              <MenuSep />
              <MenuLabel>Add panel</MenuLabel>
              {addable.map((p) => (
                <MenuItem
                  key={p.id}
                  icon={p.icon}
                  onClick={() => dispatch({ type: 'openPanel', panel: p.id, to: 'main' })}
                >
                  {p.title}
                </MenuItem>
              ))}
            </>
          )}
        </Menu>

        <IconButton
          icon={theme === 'dark' ? Sun : Moon}
          label="Toggle theme"
          onClick={onToggleTheme}
        />
      </div>
    </header>
  );
}
