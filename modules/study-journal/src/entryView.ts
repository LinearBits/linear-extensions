import { entryMatches, type JournalEntry } from './journalClient';

export type EntrySort = 'recent' | 'az';

export const ENTRY_SORTS: readonly EntrySort[] = ['recent', 'az'];

const updatedAt = (entry: JournalEntry) => Date.parse(entry.updatedAt) || 0;

/** The entries a search shows, most recently updated first or by ID. */
export function visibleEntries(
  entries: readonly JournalEntry[],
  query: string,
  sort: EntrySort,
): JournalEntry[] {
  const needle = query.trim().toLowerCase();
  const shown = needle ? entries.filter((entry) => entryMatches(entry, needle)) : [...entries];
  return shown.sort(
    sort === 'az'
      ? (a, b) => a.itemId.localeCompare(b.itemId)
      : (a, b) => updatedAt(b) - updatedAt(a),
  );
}

/** The entry a `?item=` deep link (from Global Search) asks to open, if any. */
export function queryItemId(search: string | undefined): string | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('item')?.trim();
  return raw ? raw : null;
}
