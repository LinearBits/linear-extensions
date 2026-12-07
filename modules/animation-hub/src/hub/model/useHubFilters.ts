import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { AnimationMeta } from '@linear-anim/runtime';
import { applyFilters, countByDifficulty, countByTier, topTags } from './selectors';
import type { LinkedFilters } from './hubUrl';
import { DEFAULT_FILTERS, type HubFilters, type SortKey } from './types';

/** Catalog filter/facet state for the Hub sidebar, starting from the filters a link carried. */
export function useHubFilters(animations: AnimationMeta[], linked?: LinkedFilters) {
  const [filters, setFilters] = useState<HubFilters>(() => ({ ...DEFAULT_FILTERS, ...linked }));

  const setQuery = useCallback((query: string) => setFilters((f) => ({ ...f, query })), []);
  const setTier = useCallback((tier: string) => setFilters((f) => ({ ...f, tier })), []);
  const setDifficulty = useCallback(
    (difficulty: string) => setFilters((f) => ({ ...f, difficulty })),
    [],
  );
  const setSort = useCallback((sort: SortKey) => setFilters((f) => ({ ...f, sort })), []);
  const toggleTag = useCallback(
    (tag: string) =>
      setFilters((f) => ({
        ...f,
        tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
      })),
    [],
  );
  const clearFilters = useCallback(
    () => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort })),
    [],
  );
  /** Takes the search, tags and sort from a link opened while the Hub is showing. */
  const adoptFilters = useCallback(
    (next: LinkedFilters) => setFilters((f) => ({ ...f, ...next })),
    [],
  );

  // Typing re-filters the whole catalog and re-lays out the gallery and map;
  // a deferred query keeps the search box responsive while that catches up.
  // filtersActive follows the same query as `visible`, so an empty result is
  // never shown as "filters off" while the deferred list catches up.
  const query = useDeferredValue(filters.query);
  const { tier, difficulty, tags, sort } = filters;
  const filtersActive =
    query.trim() !== '' || tier !== 'all' || difficulty !== 'all' || tags.length > 0;
  const visible = useMemo(
    () => applyFilters(animations, { query, tier, difficulty, tags, sort }),
    [animations, query, tier, difficulty, tags, sort],
  );
  const tierCounts = useMemo(() => countByTier(animations), [animations]);
  const tierScoped = useMemo(
    () => (filters.tier === 'all' ? animations : animations.filter((a) => a.tier === filters.tier)),
    [animations, filters.tier],
  );
  const difficultyCounts = useMemo(() => countByDifficulty(tierScoped), [tierScoped]);
  const topTagFacets = useMemo(() => topTags(tierScoped), [tierScoped]);

  return {
    filters,
    setQuery,
    setTier,
    setDifficulty,
    setSort,
    toggleTag,
    clearFilters,
    adoptFilters,
    filtersActive,
    visible,
    tierCounts,
    difficultyCounts,
    topTags: topTagFacets,
  };
}
