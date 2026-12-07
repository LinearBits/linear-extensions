import { useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronRight,
  MoveRight,
  MoreVertical,
  PanelBottom,
  Plus,
  X,
} from 'lucide-react';
import { announce } from '@linearbits/sdk/ui';
import { CollapsedBar, CollapsedRail } from './CollapsedDock';
import { useDock } from './DockProvider';
import { focusAfterLayout, successorSelectors, tabSelector } from './dockFocus';
import { DOCK_LIMITS, SLOT_IDS, SLOT_LABELS, type SlotId } from './dockTypes';
import { Splitter } from './Splitter';
import { useClosedPanels } from './useClosedPanels';
import { getPanel } from '../panels/registry';
import { useHubBrowse } from '../model/HubProvider';
import { IconButton, EmptyState, FOCUS_RING } from '../ui/primitives';
import { Menu, MenuItem, MenuLabel, MenuSep } from '../ui/Menu';
import { PanelBoundary } from '../ui/PanelBoundary';
import { cn } from '../ui/cn';

/** Ephemeral drag state (dataTransfer is unreliable mid-dragover). */
let drag: { slot: SlotId; index: number } | null = null;

export function DockArea() {
  const { dock, dispatch } = useDock();
  const right = dock.slots.right;
  const bottom = dock.slots.bottom;
  const showRight = right.panels.length > 0;
  const showBottom = bottom.panels.length > 0;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-bg sm:overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-none flex-col sm:flex-1 sm:flex-row">
        <div className="h-[380px] min-h-0 min-w-0 shrink-0 sm:h-auto sm:flex-1">
          <DockSlot slot="main" />
        </div>

        {showRight && !right.collapsed && (
          <>
            <div className="hidden sm:block">
              <Splitter
                axis="x"
                value={dock.rightWidth}
                invert
                min={DOCK_LIMITS.rightWidth[0]}
                max={DOCK_LIMITS.rightWidth[1]}
                onChange={(v) => dispatch({ type: 'resize', rightWidth: v })}
                label="Resize right dock"
              />
            </div>
            <div
              className="h-[280px] min-h-0 w-full shrink-0 border-t border-edge sm:h-auto sm:w-[var(--hub-right-width)] sm:border-s sm:border-t-0"
              style={{ '--hub-right-width': `${dock.rightWidth}px` } as CSSProperties}
            >
              <DockSlot slot="right" />
            </div>
          </>
        )}
        {showRight && right.collapsed && (
          <>
            <div className="sm:hidden">
              <CollapsedBar slot="right" />
            </div>
            <div className="hidden sm:flex">
              <CollapsedRail slot="right" />
            </div>
          </>
        )}
      </div>

      {showBottom && !bottom.collapsed && (
        <>
          <div className="hidden sm:block">
            <Splitter
              axis="y"
              value={dock.bottomHeight}
              invert
              min={DOCK_LIMITS.bottomHeight[0]}
              max={DOCK_LIMITS.bottomHeight[1]}
              onChange={(v) => dispatch({ type: 'resize', bottomHeight: v })}
              label="Resize bottom dock"
            />
          </div>
          <div
            className="h-[320px] min-h-0 shrink-0 border-t border-edge sm:h-[var(--hub-bottom-height)]"
            style={{ '--hub-bottom-height': `${dock.bottomHeight}px` } as CSSProperties}
          >
            <DockSlot slot="bottom" />
          </div>
        </>
      )}
      {showBottom && bottom.collapsed && <CollapsedBar slot="bottom" />}
    </div>
  );
}

/**
 * Isolates one docked panel; a crash there clears when the author opens
 * another animation. Only this wrapper follows the selection: the panel
 * element passed in stays the same, so it is not re-rendered for it.
 */
function PanelHost({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const { selectedId } = useHubBrowse();
  return (
    <PanelBoundary what={`the ${title.toLowerCase()} panel`} resetKeys={[id, selectedId]}>
      {children}
    </PanelBoundary>
  );
}

function DockSlot({ slot }: { slot: SlotId }) {
  const { dock } = useDock();
  const s = dock.slots[slot];

  // Right/bottom hide entirely when empty; main keeps its tab bar so its
  // + menu can always re-add a panel.
  if (!s.panels.length && slot !== 'main') return null;

  const active = s.active && s.panels.includes(s.active) ? s.active : (s.panels[0] ?? null);
  const def = active ? getPanel(active) : undefined;

  return (
    <section
      aria-label={def ? `${def.title} panel` : `${SLOT_LABELS[slot]} panel`}
      className="flex h-full min-h-0 min-w-0 flex-col"
    >
      <DockTabBar slot={slot} active={active} />
      <div className="flex min-h-0 flex-1 flex-col overflow-clip bg-bg">
        {def ? (
          <PanelHost id={def.id} title={def.title}>
            {def.render()}
          </PanelHost>
        ) : (
          <EmptyState icon={Plus} title="Empty panel" hint="Use the + above to add a panel here." />
        )}
      </div>
    </section>
  );
}

function DockTabBar({ slot, active }: { slot: SlotId; active: string | null }) {
  const { dock, dispatch } = useDock();
  const s = dock.slots[slot];
  const addable = useClosedPanels();

  return (
    <div
      data-dock-tabs={slot}
      className="flex h-10 items-center gap-0.5 border-b border-edge bg-panel px-1.5"
    >
      <div
        role="group"
        aria-label={`${SLOT_LABELS[slot]} tabs`}
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
      >
        {s.panels.map((pid, i) => (
          <Tab key={pid} slot={slot} panelId={pid} index={i} active={pid === active} />
        ))}
      </div>

      <Menu icon={Plus} label="Add panel" align="end">
        <MenuLabel>Add panel</MenuLabel>
        {addable.length ? (
          addable.map((p) => (
            <MenuItem
              key={p.id}
              icon={p.icon}
              hint={p.description}
              onClick={() => dispatch({ type: 'openPanel', panel: p.id, to: slot })}
            >
              {p.title}
            </MenuItem>
          ))
        ) : (
          <MenuItem disabled>All panels are open</MenuItem>
        )}
      </Menu>

      {slot !== 'main' && (
        <IconButton
          icon={slot === 'bottom' ? ChevronDown : ChevronRight}
          iconClassName={slot === 'bottom' ? undefined : 'rtl:-scale-x-100'}
          label="Collapse dock"
          size="xs"
          data-dock-collapse={slot}
          onClick={() => {
            dispatch({ type: 'toggleCollapse', slot });
            focusAfterLayout(`[data-dock-expand="${slot}"]`);
          }}
        />
      )}
    </div>
  );
}

function Tab({
  slot,
  panelId,
  index,
  active,
}: {
  slot: SlotId;
  panelId: string;
  index: number;
  active: boolean;
}) {
  const { dock, dispatch } = useDock();
  const [over, setOver] = useState(false);
  const def = getPanel(panelId);
  if (!def) return null;
  const Icon = def.icon;
  const targets = SLOT_IDS.filter((t) => t !== slot);

  const onDragStart = () => {
    drag = { slot, index };
  };
  const onDragOver = (e: DragEvent) => {
    if (drag && drag.slot === slot) {
      e.preventDefault();
      setOver(true);
    }
  };
  // A cancelled drag never drops; clear it so a later foreign drag onto a tab
  // does not reorder with this stale index.
  const onDragEnd = () => {
    drag = null;
    setOver(false);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (drag && drag.slot === slot && drag.index !== index) {
      dispatch({ type: 'reorder', slot, from: drag.index, to: index });
    }
    drag = null;
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'group flex shrink-0 items-center rounded-md transition-colors',
        active ? 'bg-panelup' : 'hover:bg-panel2',
        over && 'ring-1 ring-accent/60',
      )}
    >
      <button
        type="button"
        aria-pressed={active}
        data-dock-tab={panelId}
        onClick={() => dispatch({ type: 'setActive', slot, panel: panelId })}
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-md ps-2 text-[11px] font-medium transition-colors',
          FOCUS_RING,
          active ? 'pe-1 text-ink' : 'pe-2 text-ink3 hover:text-ink2',
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {def.title}
      </button>
      {active && (
        <Menu icon={MoreVertical} label={`${def.title} options`} align="end" width={190}>
          <MenuLabel>Move to</MenuLabel>
          {targets.map((t) => (
            <MenuItem
              key={t}
              icon={t === 'bottom' ? PanelBottom : MoveRight}
              iconClassName={t === 'bottom' ? undefined : 'rtl:-scale-x-100'}
              onClick={() => {
                dispatch({ type: 'movePanel', panel: panelId, to: t });
                focusAfterLayout(tabSelector(panelId));
                announce(`Moved ${def.title} to ${SLOT_LABELS[t]}`);
              }}
            >
              {SLOT_LABELS[t]}
            </MenuItem>
          ))}
          <MenuSep />
          <MenuItem
            icon={X}
            danger
            onClick={() => {
              const next = successorSelectors(dock, slot, panelId);
              dispatch({ type: 'closePanel', panel: panelId });
              focusAfterLayout(...next);
              announce(`Closed ${def.title}`);
            }}
          >
            Close panel
          </MenuItem>
        </Menu>
      )}
    </div>
  );
}
