import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '@linearbits/sdk/ui';
import { useHub } from '../model/HubProvider';
import { useDock } from '../dock/DockProvider';
import { useTheme } from '../model/useTheme';
import { useHotkeys } from '../model/useHotkeys';
import { DockArea } from '../dock/DockView';
import { Splitter } from '../dock/Splitter';
import { DOCK_LIMITS } from '../dock/dockTypes';
import { densityStyle, useHubDensity } from '../ui/density';
import { SCRIM } from '../ui/primitives';
import { cn } from '../ui/cn';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { BottomBar } from './BottomBar';
import { CommandPalette } from './CommandPalette';

export function HubShell() {
  const { theme, toggle } = useTheme();
  const { dock, dispatch } = useDock();
  const [density] = useHubDensity();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closeDrawer = useCallback(() => setMobileSidebarOpen(false), []);
  const toggleSidebar = useCallback(() => {
    if (window.matchMedia('(max-width: 639px)').matches) {
      setMobileSidebarOpen((open) => !open);
      return;
    }
    dispatch({ type: 'toggleSidebar' });
  }, [dispatch]);
  const focusSearch = useCallback(() => {
    if (mobileSidebarOpen) return;
    searchRef.current?.focus();
    searchRef.current?.select();
  }, [mobileSidebarOpen]);

  // The mobile filter drawer is modal: focus stays inside, Escape dismisses it.
  // When it closes because the window grew, its phone-only opener is hidden,
  // so focus lands in the search box instead of the page body.
  useFocusTrap(mobileSidebarOpen, drawerRef, {
    onEscape: closeDrawer,
    fallbackFocusRef: searchRef,
  });

  // From sm up the drawer is display:none, and a trap left open there would
  // cycle Tab through controls nobody can see.
  useEffect(() => {
    if (!mobileSidebarOpen || typeof window.matchMedia !== 'function') return;
    const wide = window.matchMedia('(min-width: 640px)');
    const sync = () => {
      if (wide.matches) setMobileSidebarOpen(false);
    };
    sync();
    wide.addEventListener('change', sync);
    return () => wide.removeEventListener('change', sync);
  }, [mobileSidebarOpen]);

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-bg text-ink"
      data-density={density}
      style={densityStyle(density)}
    >
      {!paletteOpen && (
        <HubHotkeys
          openPalette={openPalette}
          toggleSidebar={toggleSidebar}
          focusSearch={focusSearch}
        />
      )}
      <TopBar
        searchRef={searchRef}
        onOpenPalette={openPalette}
        onToggleSidebar={toggleSidebar}
        mobileSidebarOpen={mobileSidebarOpen}
        theme={theme}
        onToggleTheme={toggle}
      />

      <div className="relative flex min-h-0 min-w-0 flex-1">
        {dock.sidebarCollapsed ? (
          <div className="hidden w-11 shrink-0 border-e border-edge sm:block">
            <Sidebar />
          </div>
        ) : (
          <>
            <div className="hidden min-h-0 shrink-0 sm:block" style={{ width: dock.sidebarWidth }}>
              <Sidebar />
            </div>
            <div className="hidden sm:block">
              <Splitter
                axis="x"
                value={dock.sidebarWidth}
                min={DOCK_LIMITS.sidebarWidth[0]}
                max={DOCK_LIMITS.sidebarWidth[1]}
                onChange={(v) => dispatch({ type: 'resize', sidebarWidth: v })}
                label="Resize sidebar"
              />
            </div>
          </>
        )}

        <DockArea />

        {mobileSidebarOpen && (
          <div className="absolute inset-0 z-30 flex sm:hidden">
            <div
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Filters"
              className="min-h-0 w-72 max-w-[82vw] shrink-0 border-e border-edge bg-panel shadow-theme-lg"
            >
              <Sidebar forceFull onClose={closeDrawer} />
            </div>
            <button
              type="button"
              aria-label="Close filters"
              tabIndex={-1}
              className={cn('min-w-0 flex-1', SCRIM)}
              onClick={closeDrawer}
            />
          </div>
        )}
      </div>

      <BottomBar />

      {paletteOpen && (
        <CommandPalette
          open
          onClose={() => setPaletteOpen(false)}
          theme={theme}
          onToggleTheme={toggle}
          onToggleSidebar={toggleSidebar}
        />
      )}
    </div>
  );
}

function HubHotkeys({
  openPalette,
  toggleSidebar,
  focusSearch,
}: {
  openPalette: () => void;
  toggleSidebar: () => void;
  focusSearch: () => void;
}) {
  const { save, selectRelative } = useHub();
  useHotkeys({
    onPalette: openPalette,
    onSave: () => void save(),
    onToggleSidebar: toggleSidebar,
    onPrev: () => selectRelative(-1),
    onNext: () => selectRelative(1),
    onFocusSearch: focusSearch,
  });
  return null;
}
