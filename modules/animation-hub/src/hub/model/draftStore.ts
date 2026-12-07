/** Persist unsaved Hub editor buffers across reloads (size-capped). */

const KEY = 'animhub.drafts.v1';
const MAX_ENTRIES = 20;
const MAX_CHARS = 400_000;
const WRITE_DELAY_MS = 500;

export type DraftBuf = {
  source: string;
  saved: string;
  path: string | null;
  revision: string | null;
  updatedAt: number;
};

type DraftMap = Record<string, DraftBuf>;
const queuedDrafts = new Map<string, DraftBuf>();
const dropListeners = new Map<string, (id: string) => void>();
/** Ids whose latest draft could not be kept; reported once until one is kept again. */
const dropped = new Set<string>();
let writeTimer: ReturnType<typeof setTimeout> | null = null;

function readAll(): DraftMap {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as DraftMap)
      : {};
  } catch {
    return {};
  }
}

function writeAll(map: DraftMap): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
    return true;
  } catch {
    /* quota / private mode */
    return false;
  }
}

export function loadDraft(id: string): DraftBuf | null {
  const entry = readAll()[id];
  if (!entry || typeof entry.source !== 'string' || typeof entry.saved !== 'string') return null;
  // Only restore when the buffer is dirty relative to last saved snapshot.
  if (entry.source === entry.saved) return null;
  return {
    source: entry.source,
    saved: entry.saved,
    path: typeof entry.path === 'string' ? entry.path : null,
    revision: typeof entry.revision === 'string' ? entry.revision : null,
    updatedAt:
      typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0,
  };
}

/**
 * False when the draft could not be kept (too large, or storage refused it). An
 * older draft for the same id is removed then, or a reload would restore it
 * over the newer edits as if it were the latest.
 */
export function saveDraft(id: string, buf: DraftBuf): boolean {
  if (buf.source === buf.saved) {
    clearDraft(id);
    return true;
  }
  const map = readAll();
  if (buf.source.length <= MAX_CHARS) {
    map[id] = { ...buf, updatedAt: Date.now() };
    const ids = Object.keys(map).sort(
      (a, b) => (map[b]!.updatedAt ?? 0) - (map[a]!.updatedAt ?? 0),
    );
    while (ids.length > MAX_ENTRIES) {
      const drop = ids.pop();
      if (drop) delete map[drop];
    }
    if (writeAll(map)) return true;
  }
  if (id in map) {
    delete map[id];
    writeAll(map);
  }
  return false;
}

export function queueDraftSave(id: string, buf: DraftBuf, onDropped?: (id: string) => void): void {
  queuedDrafts.set(id, buf);
  if (onDropped) dropListeners.set(id, onDropped);
  if (writeTimer !== null) clearTimeout(writeTimer);
  writeTimer = setTimeout(flushQueuedDrafts, WRITE_DELAY_MS);
}

export function flushQueuedDrafts(): void {
  if (writeTimer !== null) clearTimeout(writeTimer);
  writeTimer = null;
  const drafts = Array.from(queuedDrafts);
  const listeners = new Map(dropListeners);
  queuedDrafts.clear();
  dropListeners.clear();
  for (const [id, buf] of drafts) {
    if (saveDraft(id, buf)) {
      dropped.delete(id);
    } else if (!dropped.has(id)) {
      dropped.add(id);
      listeners.get(id)?.(id);
    }
  }
}

export function clearDraft(id: string): void {
  queuedDrafts.delete(id);
  dropListeners.delete(id);
  dropped.delete(id);
  const map = readAll();
  if (!(id in map)) return;
  delete map[id];
  writeAll(map);
}
