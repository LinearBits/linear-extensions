/**
 * A small, dependency-free docking model. Panels live in named slots; each
 * slot is a tabbed stack. Panels can be moved between slots, closed, and the
 * slots resized/collapsed. The whole layout serialises to localStorage.
 *
 * "Tacoable": every panel is a movable, stackable tab — drag a tab or use its
 * menu to re-dock it to another region.
 */
export type SlotId = 'main' | 'right' | 'bottom';

export const SLOT_IDS: SlotId[] = ['main', 'right', 'bottom'];

export const SLOT_LABELS: Record<SlotId, string> = {
  main: 'Main',
  right: 'Right dock',
  bottom: 'Bottom dock',
};

export interface DockSlotState {
  panels: string[];
  active: string | null;
  collapsed: boolean;
}

export interface DockState {
  slots: Record<SlotId, DockSlotState>;
  rightWidth: number;
  bottomHeight: number;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
}

export const DEFAULT_DOCK: DockState = {
  slots: {
    // Gallery is the hero and owns the main content area; the editor rides along
    // as a tab. Details/Inspector sit in a slim right rail; the live preview is a
    // bottom strip — mapping to the top / sidebar / content / bottom shell.
    main: { panels: ['gallery', 'editor'], active: 'gallery', collapsed: false },
    right: { panels: ['details', 'inspector'], active: 'details', collapsed: false },
    bottom: { panels: ['preview', 'console'], active: 'preview', collapsed: false },
  },
  rightWidth: 320,
  bottomHeight: 264,
  sidebarWidth: 244,
  sidebarCollapsed: false,
};

export type DockAction =
  | { type: 'setActive'; slot: SlotId; panel: string }
  | { type: 'movePanel'; panel: string; to: SlotId }
  | { type: 'openPanel'; panel: string; to?: SlotId }
  | { type: 'closePanel'; panel: string }
  | { type: 'reorder'; slot: SlotId; from: number; to: number }
  | { type: 'toggleCollapse'; slot: SlotId }
  | { type: 'resize'; rightWidth?: number; bottomHeight?: number; sidebarWidth?: number }
  | { type: 'toggleSidebar' }
  | { type: 'reset' };

export const DOCK_LIMITS = {
  rightWidth: [300, 760] as const,
  bottomHeight: [140, 560] as const,
  sidebarWidth: [200, 420] as const,
};

function clamp(v: number, [min, max]: readonly [number, number]): number {
  return Math.max(min, Math.min(max, v));
}

/** Find which slot currently owns a panel, if any. */
function slotOf(state: DockState, panel: string): SlotId | null {
  for (const id of SLOT_IDS) {
    if (state.slots[id].panels.includes(panel)) return id;
  }
  return null;
}

function withoutPanel(slot: DockSlotState, panel: string): DockSlotState {
  if (!slot.panels.includes(panel)) return slot;
  const panels = slot.panels.filter((p) => p !== panel);
  const active = slot.active === panel ? (panels[0] ?? null) : slot.active;
  return { ...slot, panels, active };
}

export function dockReducer(state: DockState, action: DockState | DockAction): DockState {
  // Allow hydrating a whole state (used by the persistence loader).
  if ('slots' in action) return action;

  switch (action.type) {
    case 'setActive': {
      const slot = state.slots[action.slot];
      if (!slot.panels.includes(action.panel)) return state;
      return {
        ...state,
        slots: {
          ...state.slots,
          [action.slot]: { ...slot, active: action.panel, collapsed: false },
        },
      };
    }
    case 'movePanel': {
      const from = slotOf(state, action.panel);
      if (from === action.to) {
        // Re-dock to same slot just activates it.
        return dockReducer(state, { type: 'setActive', slot: action.to, panel: action.panel });
      }
      const slots = { ...state.slots };
      if (from) slots[from] = withoutPanel(slots[from], action.panel);
      const target = slots[action.to];
      slots[action.to] = {
        ...target,
        panels: [...target.panels, action.panel],
        active: action.panel,
        collapsed: false,
      };
      return { ...state, slots };
    }
    case 'openPanel': {
      const existing = slotOf(state, action.panel);
      if (existing) {
        return dockReducer(state, { type: 'setActive', slot: existing, panel: action.panel });
      }
      return dockReducer(state, {
        type: 'movePanel',
        panel: action.panel,
        to: action.to ?? 'main',
      });
    }
    case 'closePanel': {
      const from = slotOf(state, action.panel);
      if (!from) return state;
      return {
        ...state,
        slots: { ...state.slots, [from]: withoutPanel(state.slots[from], action.panel) },
      };
    }
    case 'reorder': {
      const slot = state.slots[action.slot];
      const panels = [...slot.panels];
      if (action.from < 0 || action.from >= panels.length) return state;
      const [moved] = panels.splice(action.from, 1);
      if (moved === undefined) return state;
      panels.splice(clamp(action.to, [0, panels.length]), 0, moved);
      return { ...state, slots: { ...state.slots, [action.slot]: { ...slot, panels } } };
    }
    case 'toggleCollapse': {
      const slot = state.slots[action.slot];
      return {
        ...state,
        slots: { ...state.slots, [action.slot]: { ...slot, collapsed: !slot.collapsed } },
      };
    }
    case 'resize': {
      return {
        ...state,
        ...(action.rightWidth != null
          ? { rightWidth: clamp(action.rightWidth, DOCK_LIMITS.rightWidth) }
          : {}),
        ...(action.bottomHeight != null
          ? { bottomHeight: clamp(action.bottomHeight, DOCK_LIMITS.bottomHeight) }
          : {}),
        ...(action.sidebarWidth != null
          ? { sidebarWidth: clamp(action.sidebarWidth, DOCK_LIMITS.sidebarWidth) }
          : {}),
      };
    }
    case 'toggleSidebar':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };
    case 'reset':
      return DEFAULT_DOCK;
    default:
      return state;
  }
}
