import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useHubHost } from '../host/hostBridge';
import { DEFAULT_FILTERS, type HubFilters, type SortKey } from './types';

/**
 * The part of the Hub's view a link carries: the search, the tag filter and
 * the sort. They use the app's route-filter params (`q`, `tag`, `sort`), which
 * the shell drops when the reader moves to another page, so they never leak.
 */
export type LinkedFilters = Pick<HubFilters, 'query' | 'tags' | 'sort'>;

const SORTS: readonly SortKey[] = ['tier', 'title', 'difficulty', 'id'];

function isSort(value: string | null): value is SortKey {
  return SORTS.some((sort) => sort === value);
}

function readLink(search: string): LinkedFilters {
  const params = new URLSearchParams(search);
  const sort = params.get('sort');
  return {
    query: params.get('q') ?? '',
    tags: params.getAll('tag').filter(Boolean),
    sort: isSort(sort) ? sort : DEFAULT_FILTERS.sort,
  };
}

function keyOf({ query, tags, sort }: LinkedFilters): string {
  return [query, sort, ...tags].join('\u0000');
}

/** Writes the filters over the current entry, keeping every other param and the hash. */
function writeLink({ query, tags, sort }: LinkedFilters, replaceUrl: (url: string) => void): void {
  const params = new URLSearchParams(location.search);
  if (query) params.set('q', query);
  else params.delete('q');
  params.delete('tag');
  for (const tag of tags) params.append('tag', tag);
  if (sort !== DEFAULT_FILTERS.sort) params.set('sort', sort);
  else params.delete('sort');
  const search = params.toString();
  replaceUrl(`${location.pathname}${search ? `?${search}` : ''}${location.hash}`);
}

const serverSearch = () => '';

/** The filters the Hub opened with, read once for its initial state. */
export function useOpeningFilters(): LinkedFilters {
  const [linked] = useState(() => readLink(typeof location === 'undefined' ? '' : location.search));
  return linked;
}

/**
 * Mirrors the search, tag filter and sort into the address, so a reload or a
 * shared link opens the same view. Writes replace the entry: typing adds no
 * history. When the address changes under the Hub (a link to it while it is
 * open) the Hub adopts it.
 */
export function useHubLinkSync(filters: LinkedFilters, adopt: (next: LinkedFilters) => void): void {
  const { location: hostLocation } = useHubHost();
  const search = useSyncExternalStore(hostLocation.subscribe, hostLocation.getSearch, serverSearch);
  const urlKey = keyOf(readLink(search));
  const stateKey = keyOf(filters);
  const written = useRef(urlKey);
  const previous = useRef(stateKey);
  const latest = useRef({ filters, search, adopt, replaceUrl: hostLocation.replaceUrl });
  latest.current = { filters, search, adopt, replaceUrl: hostLocation.replaceUrl };

  useEffect(() => {
    if (urlKey === written.current) return;
    written.current = urlKey;
    latest.current.adopt(readLink(latest.current.search));
  }, [urlKey]);

  useEffect(() => {
    if (stateKey === previous.current) return;
    previous.current = stateKey;
    if (stateKey === written.current) return;
    written.current = stateKey;
    writeLink(latest.current.filters, latest.current.replaceUrl);
  }, [stateKey]);
}
