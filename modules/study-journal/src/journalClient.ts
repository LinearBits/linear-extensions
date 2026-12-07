import type { PlatformHost } from '@linearbits/sdk';

export interface JournalEntry {
  itemId: string;
  language: string;
  takeaway: string;
  invariantNote: string;
  verifiedSolves: number;
  createdAt: string;
  updatedAt: string;
}

/** What the journal reads and writes through: the viewer, module state and the API. */
export type JournalHost = Pick<PlatformHost, 'viewer' | 'state' | 'fetch'>;

const LOCAL_ENTRIES_KEY = 'entries';

/** The journal API is off (or the entry is already gone): this device's copy is the journal. */
const NOT_FOUND = 404;

const BAD_REQUEST = 400;

/** The journal's own limits, so a field never takes more than a save can keep. */
export const TAKEAWAY_MAX = 4000;
export const INVARIANT_MAX = 2000;

/** What the journal accepts as an item ID (the server's rule). */
const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

/** The journal API answered a write with an error status. */
class JournalRefused extends Error {
  readonly status: number;

  constructor(status: number, what: string) {
    super(`The journal refused the ${what} (${status}).`);
    this.name = 'JournalRefused';
    this.status = status;
  }
}

/** True when the journal turned an entry away because its item ID breaks the ID rule. */
export function refusedForItemId(error: unknown, itemId: string): boolean {
  return (
    error instanceof JournalRefused && error.status === BAD_REQUEST && !ITEM_ID.test(itemId.trim())
  );
}

function readLocalEntries(host: JournalHost): JournalEntry[] {
  return host.state.getLocal<JournalEntry[]>(LOCAL_ENTRIES_KEY, []);
}

function writeLocalEntries(host: JournalHost, entries: JournalEntry[]): void {
  host.state.setLocal(LOCAL_ENTRIES_KEY, entries);
}

/** True when the entry's ID, takeaway or invariant contains `needle` (already lower-cased). */
export function entryMatches(entry: JournalEntry, needle: string): boolean {
  return [entry.itemId, entry.takeaway, entry.invariantNote].some((text) =>
    text.toLowerCase().includes(needle),
  );
}

export function searchCachedEntries(host: JournalHost, query: string): JournalEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return readLocalEntries(host).filter((entry) => entryMatches(entry, q));
}

export async function listJournalEntries(
  host: JournalHost,
  itemId?: string,
): Promise<JournalEntry[]> {
  if (!host.viewer.signedIn) {
    const all = readLocalEntries(host);
    return itemId ? all.filter((entry) => entry.itemId === itemId) : all;
  }
  const suffix = itemId ? `?itemId=${encodeURIComponent(itemId)}` : '';
  const res = await host.fetch(`/api/ext/study-journal/entries${suffix}`);
  if (!res.ok) {
    if (res.status !== NOT_FOUND) throw new JournalRefused(res.status, 'read');
    const fallback = readLocalEntries(host);
    return itemId ? fallback.filter((entry) => entry.itemId === itemId) : fallback;
  }
  const body = (await res.json()) as { entries?: JournalEntry[] };
  const entries = Array.isArray(body.entries) ? body.entries : [];
  if (!itemId) writeLocalEntries(host, entries);
  return entries;
}

export async function saveJournalEntry(
  host: JournalHost,
  input: { itemId: string; takeaway: string; invariantNote: string; language: string },
): Promise<JournalEntry> {
  const trimmedItem = input.itemId.trim();
  const trimmedTakeaway = input.takeaway.trim();
  const trimmedInvariant = input.invariantNote.trim();
  const trimmedLanguage = input.language.trim();

  if (host.viewer.signedIn) {
    const res = await host.fetch(
      `/api/ext/study-journal/entries/${encodeURIComponent(trimmedItem)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          takeaway: trimmedTakeaway,
          invariantNote: trimmedInvariant,
          language: trimmedLanguage,
        }),
      },
    );
    if (res.ok) {
      const body = (await res.json()) as { entry: JournalEntry };
      const next = [
        body.entry,
        ...readLocalEntries(host).filter((entry) => entry.itemId !== trimmedItem),
      ];
      writeLocalEntries(host, next);
      return body.entry;
    }
    if (res.status !== NOT_FOUND) throw new JournalRefused(res.status, 'entry');
  }

  const now = new Date().toISOString();
  const current = readLocalEntries(host);
  const existing = current.find((entry) => entry.itemId === trimmedItem);
  const localEntry: JournalEntry = {
    itemId: trimmedItem,
    language: trimmedLanguage,
    takeaway: trimmedTakeaway,
    invariantNote: trimmedInvariant,
    verifiedSolves: existing?.verifiedSolves ?? 0,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  writeLocalEntries(host, [localEntry, ...current.filter((entry) => entry.itemId !== trimmedItem)]);
  return localEntry;
}

export async function deleteJournalEntry(host: JournalHost, itemId: string): Promise<void> {
  const trimmed = itemId.trim();
  if (host.viewer.signedIn) {
    const res = await host.fetch(`/api/ext/study-journal/entries/${encodeURIComponent(trimmed)}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== NOT_FOUND) {
      throw new JournalRefused(res.status, 'delete');
    }
  }
  writeLocalEntries(
    host,
    readLocalEntries(host).filter((entry) => entry.itemId !== trimmed),
  );
}
