import { describe, expect, it } from 'vitest';
import { successorSelectors, tabSelector } from './dockFocus';
import { DEFAULT_DOCK } from './dockTypes';

const ADD_PANEL = '[data-dock-tabs="main"] [aria-label="Add panel"]';

describe('tabSelector', () => {
  it('targets the tab button of one panel', () => {
    expect(tabSelector('inspector')).toBe('[data-dock-tab="inspector"]');
  });
});

describe('successorSelectors', () => {
  it('prefers the tab that takes the closed panel’s place, then the main tab', () => {
    expect(successorSelectors(DEFAULT_DOCK, 'right', 'details')).toEqual([
      tabSelector('inspector'),
      tabSelector('gallery'),
      ADD_PANEL,
    ]);
  });

  it('skips the main tab when the closed panel is the main tab', () => {
    expect(successorSelectors(DEFAULT_DOCK, 'main', 'gallery')).toEqual([
      tabSelector('editor'),
      ADD_PANEL,
    ]);
  });

  it('falls back to "Add panel" when nothing else is open', () => {
    const lone = {
      ...DEFAULT_DOCK,
      slots: {
        ...DEFAULT_DOCK.slots,
        main: { panels: ['gallery'], active: 'gallery', collapsed: false },
      },
    };
    expect(successorSelectors(lone, 'main', 'gallery')).toEqual([ADD_PANEL]);
  });
});
