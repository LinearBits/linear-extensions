import type { DockState, SlotId } from './dockTypes';

/** The first match that is on screen (the right dock has a phone bar and a desktop rail). */
function shown(selector: string): HTMLElement | undefined {
  const all = Array.from(document.querySelectorAll<HTMLElement>(selector));
  return all.find((el) => el.getClientRects().length > 0) ?? all[0];
}

/**
 * The control that pressed a dock action is often gone once the layout
 * changes (a closed tab, a collapsed slot); focus its successor after the
 * commit instead of letting it fall to the page.
 */
export function focusAfterLayout(...selectors: string[]) {
  requestAnimationFrame(() => {
    for (const selector of selectors) {
      const target = shown(selector);
      if (target) {
        target.focus();
        return;
      }
    }
  });
}

export const tabSelector = (panel: string) => `[data-dock-tab="${panel}"]`;

/**
 * Where focus goes when the active `panel` closes: the tab that takes its
 * place, else the main area's tab, else the main area's "Add panel".
 */
export function successorSelectors(dock: DockState, slot: SlotId, panel: string): string[] {
  const next = dock.slots[slot].panels.find((p) => p !== panel);
  const main = dock.slots.main.active;
  return [
    ...(next ? [tabSelector(next)] : []),
    ...(main && main !== panel ? [tabSelector(main)] : []),
    '[data-dock-tabs="main"] [aria-label="Add panel"]',
  ];
}
