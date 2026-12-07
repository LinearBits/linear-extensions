/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_FILTERS } from '../model/types';

const browse = vi.hoisted(() => ({
  visible: [] as { id: string; title: string; tier: string; difficulty?: string }[],
  catalog: null as { id: string; title: string; tier: string }[] | null,
  query: '',
  filtersActive: false,
  loading: false,
  loadFailed: false,
  clearFilters: vi.fn(),
  reload: vi.fn(async () => {}),
}));

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  ReactFlow: ({ nodes }: { nodes: { id: string; data: { title?: string } }[] }) => (
    <ul aria-label="Map">
      {nodes.map((node) => (
        <li key={node.id}>{node.data.title ?? node.id}</li>
      ))}
    </ul>
  ),
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null,
  useNodesState: (initial: unknown[]) => [initial, vi.fn(), vi.fn()],
}));
vi.mock('@xyflow/react/dist/style.css', () => ({}));
vi.mock('../model/HubProvider', () => ({
  useHubBrowse: () => ({
    animations: browse.catalog ?? browse.visible,
    visible: browse.visible,
    byId: new Map(browse.visible.map((a) => [a.id, a])),
    selectedId: null,
    select: vi.fn(),
    loading: browse.loading,
    loadFailed: browse.loadFailed,
    reload: browse.reload,
    filters: { ...DEFAULT_FILTERS, query: browse.query },
    filtersActive: browse.filtersActive,
    clearFilters: browse.clearFilters,
  }),
}));

import { MapPanel } from './MapPanel';

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  browse.visible = [];
  browse.catalog = null;
  browse.query = '';
  browse.filtersActive = false;
  browse.loading = false;
  browse.loadFailed = false;
  browse.clearFilters.mockClear();
  browse.reload.mockClear();
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 800,
    height: 600,
  } as DOMRect);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MapPanel', () => {
  it('maps the visible animations', () => {
    browse.visible = [
      { id: 'a', title: 'Alpha', tier: 'curated', difficulty: 'Easy' },
      { id: 'b', title: 'Beta', tier: 'curated', difficulty: 'Hard' },
    ];
    render(<MapPanel />);
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
  });

  it('says which search hid everything and clears it', () => {
    browse.query = 'heap';
    browse.filtersActive = true;
    render(<MapPanel />);
    expect(screen.getByText('No animations match “heap”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(browse.clearFilters).toHaveBeenCalled();
  });

  it('offers a retry when the catalog could not load', async () => {
    browse.loadFailed = true;
    render(<MapPanel />);
    expect(screen.getByText('Could not load the catalog')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    expect(browse.reload).toHaveBeenCalled();
  });

  it('reports a failed load before a search a link carried', () => {
    browse.loadFailed = true;
    browse.query = 'heap';
    browse.filtersActive = true;
    render(<MapPanel />);
    expect(screen.getByText('Could not load the catalog')).toBeTruthy();
    expect(screen.queryByText('No animations match “heap”')).toBeNull();
  });

  it('keeps the search notice when a reload fails behind a filtered catalog', () => {
    browse.catalog = [{ id: 'a', title: 'Alpha', tier: 'curated' }];
    browse.loadFailed = true;
    browse.query = 'heap';
    browse.filtersActive = true;
    render(<MapPanel />);
    expect(screen.getByText('No animations match “heap”')).toBeTruthy();
  });
});
