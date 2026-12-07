import { useCallback, useSyncExternalStore } from 'react';

type Pref = string | number | boolean;
/** `useHubPref('k', true)` reads as boolean, not the literal `true`. */
type Widen<T> = T extends boolean ? boolean : T extends number ? number : T;

const PREFIX = 'animhub.pref.';
const listeners = new Map<string, Set<() => void>>();
// Holds a choice storage refused to write (private mode, quota, SecurityError);
// it wins over the older value storage may still return.
const memory = new Map<string, Pref>();

function isPref(value: unknown): value is Pref {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

// Only primitives come back: useSyncExternalStore compares snapshots by identity,
// so a parsed object would be "new" on every read and re-render forever.
function readPref(key: string): Pref | undefined {
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return undefined;
    const value: unknown = JSON.parse(raw);
    return isPref(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function writePref(key: string, value: Pref): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
  listeners.get(key)?.forEach((notify) => notify());
}

function subscribePref(key: string, notify: () => void): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(notify);
  return () => {
    set.delete(notify);
  };
}

/**
 * A remembered presentation choice for the Hub (view mode, card toggles,
 * folded sections). Every component reading the same key stays in sync, and a
 * stale or foreign stored value falls back instead of leaking into the UI.
 */
export function useHubPref<T extends Pref>(
  key: string,
  fallback: T,
  allowed?: readonly T[],
): [Widen<T>, (next: Widen<T>) => void] {
  const subscribe = useCallback((notify: () => void) => subscribePref(key, notify), [key]);
  const getSnapshot = useCallback(() => readPref(key), [key]);
  const stored = useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  const valid = typeof stored === typeof fallback && (!allowed || allowed.includes(stored as T));
  const set = useCallback((next: Widen<T>) => writePref(key, next), [key]);
  return [(valid ? stored : fallback) as Widen<T>, set];
}
