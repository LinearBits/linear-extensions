import { describe, expect, it } from 'vitest';
import { DEFAULT_DOCK, dockReducer } from './dockTypes';

describe('dockReducer', () => {
  it('expands a collapsed dock when one of its panels is picked from the rail', () => {
    const collapsed = dockReducer(DEFAULT_DOCK, { type: 'toggleCollapse', slot: 'right' });
    expect(collapsed.slots.right.collapsed).toBe(true);

    const picked = dockReducer(collapsed, { type: 'setActive', slot: 'right', panel: 'inspector' });
    expect(picked.slots.right).toEqual({
      panels: ['details', 'inspector'],
      active: 'inspector',
      collapsed: false,
    });
  });

  it('ignores a pick for a panel the dock does not hold', () => {
    const collapsed = dockReducer(DEFAULT_DOCK, { type: 'toggleCollapse', slot: 'bottom' });
    expect(dockReducer(collapsed, { type: 'setActive', slot: 'bottom', panel: 'gallery' })).toBe(
      collapsed,
    );
  });
});
