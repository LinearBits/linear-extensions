/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DEFAULT_FILTERS } from '../model/types';

vi.mock('../model/HubProvider', () => ({
  useHubBrowse: () => ({
    animations: [],
    tierCounts: { curated: 3 },
    difficultyCounts: { Easy: 3 },
    topTags: [{ tag: 'graphs', count: 1234 }],
    filters: DEFAULT_FILTERS,
    setTier: vi.fn(),
    setDifficulty: vi.fn(),
    toggleTag: vi.fn(),
    clearFilters: vi.fn(),
    filtersActive: false,
  }),
}));

import { DockProvider } from '../dock/DockProvider';
import { Sidebar } from './Sidebar';

afterEach(cleanup);

describe('Sidebar', () => {
  it('names a tag filter with its count as separate words', () => {
    render(
      <DockProvider>
        <Sidebar />
      </DockProvider>,
    );
    const count = new Intl.NumberFormat().format(1234);
    expect(screen.getByRole('button', { name: `graphs ${count}` })).toBeTruthy();
  });
});
