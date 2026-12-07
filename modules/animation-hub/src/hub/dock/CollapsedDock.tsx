import { ChevronLeft, ChevronUp } from 'lucide-react';
import { useDock } from './DockProvider';
import { focusAfterLayout, tabSelector } from './dockFocus';
import { SLOT_LABELS, type SlotId } from './dockTypes';
import { getPanel } from '../panels/registry';
import { IconButton, FOCUS_RING } from '../ui/primitives';
import { cn } from '../ui/cn';

export function CollapsedRail({ slot }: { slot: SlotId }) {
  const { dock, dispatch } = useDock();
  const s = dock.slots[slot];
  return (
    <div className="flex w-9 shrink-0 flex-col items-center gap-1 border-s border-edge bg-panel py-2">
      <IconButton
        icon={ChevronLeft}
        iconClassName="rtl:-scale-x-100"
        label="Expand dock"
        size="xs"
        data-dock-expand={slot}
        onClick={() => {
          dispatch({ type: 'toggleCollapse', slot });
          focusAfterLayout(`[data-dock-collapse="${slot}"]`);
        }}
      />
      <div className="mt-1 flex flex-col items-center gap-1">
        {s.panels.map((pid) => {
          const def = getPanel(pid);
          if (!def) return null;
          return (
            <IconButton
              key={pid}
              icon={def.icon}
              label={def.title}
              size="xs"
              active={pid === s.active}
              onClick={() => {
                dispatch({ type: 'setActive', slot, panel: pid });
                focusAfterLayout(tabSelector(pid));
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function CollapsedBar({ slot }: { slot: SlotId }) {
  const { dock, dispatch } = useDock();
  const s = dock.slots[slot];
  return (
    <div className="flex h-8 shrink-0 items-center gap-1 border-t border-edge bg-panel px-2">
      <IconButton
        icon={ChevronUp}
        label="Expand dock"
        size="xs"
        data-dock-expand={slot}
        onClick={() => {
          dispatch({ type: 'toggleCollapse', slot });
          focusAfterLayout(`[data-dock-collapse="${slot}"]`);
        }}
      />
      <span className="text-[10px] uppercase tracking-wide text-ink3">{SLOT_LABELS[slot]}</span>
      <div className="ms-1 flex items-center gap-1">
        {s.panels.map((pid) => {
          const def = getPanel(pid);
          if (!def) return null;
          const Icon = def.icon;
          return (
            <button
              key={pid}
              type="button"
              aria-pressed={pid === s.active}
              onClick={() => {
                dispatch({ type: 'setActive', slot, panel: pid });
                focusAfterLayout(tabSelector(pid));
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-ink3 hover:bg-panelup hover:text-ink',
                FOCUS_RING,
              )}
            >
              <Icon className="h-3 w-3" aria-hidden />
              {def.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}
