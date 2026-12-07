import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import {
  DEFAULT_DOCK,
  DOCK_LIMITS,
  dockReducer,
  type DockAction,
  type DockSlotState,
  type DockState,
} from './dockTypes';
import { getPanel } from '../panels/registry';

const STORAGE_KEY = 'animhub.dock.v4';

function clampNum(v: unknown, [min, max]: readonly [number, number], fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

/** Sanitise one persisted slot: keep only registered panel ids, valid active/collapsed. */
function sanitizeSlot(saved: unknown, def: DockSlotState): DockSlotState {
  const s = (saved ?? {}) as Partial<DockSlotState>;
  const panels = Array.isArray(s.panels)
    ? s.panels.filter((p): p is string => typeof p === 'string' && !!getPanel(p))
    : def.panels;
  const active =
    typeof s.active === 'string' && panels.includes(s.active) ? s.active : (panels[0] ?? null);
  const collapsed = typeof s.collapsed === 'boolean' ? s.collapsed : def.collapsed;
  return { panels, active, collapsed };
}

interface DockContextValue {
  dock: DockState;
  dispatch: (action: DockAction) => void;
}

const DockContext = createContext<DockContextValue | null>(null);

export function useDock(): DockContextValue {
  const ctx = useContext(DockContext);
  if (!ctx) throw new Error('useDock must be used within <DockProvider>');
  return ctx;
}

/** Rebuild a validated state from a persisted blob so a malformed/stale value
 *  never crashes rendering — every field is type-checked, clamped, and (for
 *  panels) filtered against the live registry. */
function hydrate(): DockState {
  if (typeof localStorage === 'undefined') return DEFAULT_DOCK;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DOCK;
    const saved = JSON.parse(raw) as Record<string, unknown>;
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return DEFAULT_DOCK;
    const rawSlots = saved.slots;
    const slots =
      rawSlots && typeof rawSlots === 'object' && !Array.isArray(rawSlots)
        ? (rawSlots as Record<string, unknown>)
        : {};
    return {
      slots: {
        main: sanitizeSlot(slots.main, DEFAULT_DOCK.slots.main),
        right: sanitizeSlot(slots.right, DEFAULT_DOCK.slots.right),
        bottom: sanitizeSlot(slots.bottom, DEFAULT_DOCK.slots.bottom),
      },
      rightWidth: clampNum(saved.rightWidth, DOCK_LIMITS.rightWidth, DEFAULT_DOCK.rightWidth),
      bottomHeight: clampNum(
        saved.bottomHeight,
        DOCK_LIMITS.bottomHeight,
        DEFAULT_DOCK.bottomHeight,
      ),
      sidebarWidth: clampNum(
        saved.sidebarWidth,
        DOCK_LIMITS.sidebarWidth,
        DEFAULT_DOCK.sidebarWidth,
      ),
      sidebarCollapsed:
        typeof saved.sidebarCollapsed === 'boolean'
          ? saved.sidebarCollapsed
          : DEFAULT_DOCK.sidebarCollapsed,
    };
  } catch {
    return DEFAULT_DOCK;
  }
}

function persistDock(unsaved: { current: DockState | null }) {
  if (!unsaved.current) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(unsaved.current));
  } catch {
    /* storage may be unavailable (private mode) — non-fatal */
  }
  unsaved.current = null;
}

export function DockProvider({ children }: { children: ReactNode }) {
  const [dock, dispatch] = useReducer(dockReducer, undefined, hydrate);

  // Splitter drags change `dock` every frame; persist once the layout settles,
  // and flush on unmount so a change made just before leaving still sticks.
  const unsaved = useRef<DockState | null>(null);
  useEffect(() => {
    unsaved.current = dock;
    const timer = setTimeout(() => persistDock(unsaved), 250);
    return () => clearTimeout(timer);
  }, [dock]);
  useEffect(() => {
    // Unmount effects do not run on reload or tab close; pagehide does.
    const flush = () => persistDock(unsaved);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const value = useMemo(() => ({ dock, dispatch: dispatch as (a: DockAction) => void }), [dock]);

  return <DockContext.Provider value={value}>{children}</DockContext.Provider>;
}
