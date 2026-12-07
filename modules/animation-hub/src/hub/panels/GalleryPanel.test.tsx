/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_FILTERS, type HubFilters } from '../model/types';

const browse = vi.hoisted(() => ({
  visible: [] as { id: string; title: string; tier: string }[],
  catalog: null as { id: string; title: string; tier: string }[] | null,
  filters: {} as HubFilters,
  filtersActive: false,
  clearFilters: vi.fn(),
  selectedId: null as string | null,
  loading: false,
  loadFailed: false,
  reload: vi.fn(async () => {}),
}));

vi.mock('../model/HubProvider', () => ({
  useHubBrowse: () => ({
    visible: browse.visible,
    animations: browse.catalog ?? browse.visible,
    selectedId: browse.selectedId,
    select: vi.fn(),
    filters: browse.filters,
    setSort: vi.fn(),
    clearFilters: browse.clearFilters,
    filtersActive: browse.filtersActive,
    loading: browse.loading,
    loadFailed: browse.loadFailed,
    reload: browse.reload,
  }),
}));
vi.mock('../gallery/AnimationCard', () => ({
  AnimationCard: ({ meta }: { meta: { id: string } }) => <span>{meta.id}</span>,
}));

import { GalleryPanel } from './GalleryPanel';

const catalog = () =>
  Array.from({ length: 130 }, (_, index) => ({ id: `a${index}`, title: `A${index}`, tier: 't' }));

beforeEach(() => {
  localStorage.clear();
  browse.loading = false;
  browse.loadFailed = false;
  browse.catalog = null;
  browse.filters = DEFAULT_FILTERS;
  browse.filtersActive = false;
  browse.clearFilters.mockClear();
});
afterEach(cleanup);

describe('GalleryPanel paging', () => {
  it('stays on the page the author chose when the catalog reloads', () => {
    browse.visible = catalog();
    browse.selectedId = 'a5';
    const { rerender } = render(<GalleryPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/121–130 of/)).toBeTruthy();

    browse.visible = catalog();
    rerender(<GalleryPanel />);
    expect(screen.getByText(/121–130 of/)).toBeTruthy();
  });

  it('follows a new selection onto its page', () => {
    browse.visible = catalog();
    browse.selectedId = 'a5';
    const { rerender } = render(<GalleryPanel />);
    browse.selectedId = 'a70';
    rerender(<GalleryPanel />);
    expect(screen.getByText(/61–120 of/)).toBeTruthy();
  });
});

describe('GalleryPanel views', () => {
  it('switches to the compact list and remembers it', () => {
    browse.visible = catalog().slice(0, 3);
    browse.selectedId = 'a1';
    const first = render(<GalleryPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Compact list' }));
    expect(screen.getByRole('button', { name: /^A1 — / }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    first.unmount();

    render(<GalleryPanel />);
    expect(screen.getByRole('button', { name: 'Compact list' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getAllByRole('button', { name: /— Other, unrated$/ })).toHaveLength(3);
  });
});

describe('GalleryPanel states', () => {
  it('shows list-shaped placeholders while the catalog loads in list view', () => {
    localStorage.setItem('animhub.pref.gallery.view', JSON.stringify('list'));
    browse.visible = [];
    browse.loading = true;
    const { container } = render(<GalleryPanel />);
    expect(container.querySelectorAll('ul[aria-hidden="true"] li.h-12')).toHaveLength(10);
    expect(screen.getByText('loading…')).toBeTruthy();
  });

  it('offers a retry when neither the server nor the bundled manifest answered', async () => {
    browse.visible = [];
    browse.loadFailed = true;
    render(<GalleryPanel />);
    expect(screen.getByText('Could not load the catalog')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    expect(browse.reload).toHaveBeenCalled();
  });

  it('announces the match count once the search settles, not on every keystroke', () => {
    vi.useFakeTimers();
    try {
      browse.visible = catalog().slice(0, 3);
      const { rerender } = render(<GalleryPanel />);
      const status = screen.getByRole('status');
      browse.visible = catalog().slice(0, 1);
      rerender(<GalleryPanel />);
      expect(screen.getByText('1 of 1')).toBeTruthy();
      expect(status.textContent).toBe('');

      act(() => vi.advanceTimersByTime(600));
      expect(status.textContent).toBe('1 of 1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells a search that hid everything apart from an empty catalog', () => {
    browse.catalog = catalog().slice(0, 3);
    browse.visible = [];
    browse.filters = { ...DEFAULT_FILTERS, query: 'heap' };
    browse.filtersActive = true;
    render(<GalleryPanel />);
    expect(screen.getByText('No animations match “heap”')).toBeTruthy();
    expect(screen.queryByText('No animations yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(browse.clearFilters).toHaveBeenCalled();
  });

  it('says which card options only apply to the grid', async () => {
    localStorage.setItem('animhub.pref.gallery.view', JSON.stringify('list'));
    browse.visible = catalog().slice(0, 2);
    render(<GalleryPanel />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Gallery options' })));
    const compact = screen.getByRole('menuitemcheckbox', { name: /Compact cards/ });
    expect(compact.hasAttribute('disabled')).toBe(true);
    expect(compact.textContent).toContain('Card grid only');
  });
});
