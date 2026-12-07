import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';
import {
  listJournalEntries,
  refusedForItemId,
  saveJournalEntry,
  type JournalEntry,
  type JournalHost,
} from './journalClient';

/**
 * The host parts the journal uses. The ERP host is a new object after every
 * address change, but these parts keep their identity, so a read that depends
 * on them does not run again when only the URL moved.
 */
export function useJournalHost(): JournalHost {
  const { viewer, state, fetch } = usePlatformHost();
  return useMemo(() => ({ viewer, state, fetch }), [viewer, state, fetch]);
}

/** A presentation choice remembered in this module's local state. */
export function usePref(
  key: string,
  fallback: boolean,
): readonly [boolean, (next: boolean) => void];
export function usePref<T extends string>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): readonly [T, (next: T) => void];
export function usePref<T extends string | boolean>(
  key: string,
  fallback: T,
  allowed?: readonly T[],
): readonly [T, (next: T) => void] {
  const { state } = usePlatformHost();
  const [value, setValue] = useState<T>(() => {
    const stored = state.getLocal<unknown>(key, fallback);
    const valid = typeof stored === typeof fallback && (!allowed || allowed.includes(stored as T));
    return valid ? (stored as T) : fallback;
  });
  const update = useCallback(
    (next: T) => {
      setValue(next);
      state.setLocal(key, next);
    },
    [state, key],
  );
  return [value, update];
}

type SaveInput = Parameters<typeof saveJournalEntry>[1];

/** Saves an entry once at a time; a failed save is reported and resolves to null. */
export function useSaveEntry(): {
  readonly saving: boolean;
  readonly save: (input: SaveInput) => Promise<JournalEntry | null>;
} {
  const { notify } = usePlatformHost();
  const journal = useJournalHost();
  const [saving, setSaving] = useState(false);
  const save = useCallback(
    async (input: SaveInput) => {
      setSaving(true);
      try {
        return await saveJournalEntry(journal, input);
      } catch (error) {
        notify(
          refusedForItemId(error, input.itemId)
            ? `Could not save the Study Journal entry: “${input.itemId.trim()}” is not a journal ID. Use letters, digits, “.”, “_”, “:” or “-”, starting with a letter or digit.`
            : 'Could not save the Study Journal entry.',
          'error',
        );
        return null;
      } finally {
        setSaving(false);
      }
    },
    [journal, notify],
  );
  return { saving, save };
}

const CLOCK_TICK_MS = 30_000;

/** Re-renders every half minute while `ticking`, so a relative time ("5 minutes ago") stays true. */
export function useClockTick(ticking: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!ticking) return undefined;
    const timer = window.setInterval(() => setTick((count) => count + 1), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, [ticking]);
}

type EntriesResult =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly entries: readonly JournalEntry[] }
  | { readonly status: 'error' };

const LOADING: EntriesResult = { status: 'loading' };

/**
 * The journal's entries (one item's, given `itemId`), with `retry` after a failed
 * load and `update` to apply a save or delete without reloading.
 */
export function useJournalEntries(itemId?: string): EntriesResult & {
  readonly retry: () => void;
  readonly update: (change: (entries: readonly JournalEntry[]) => readonly JournalEntry[]) => void;
} {
  const journal = useJournalHost();
  const [attempt, setAttempt] = useState(0);
  const key = `${attempt}:${itemId ?? ''}`;
  const [settled, setSettled] = useState<{
    readonly key: string;
    readonly result: EntriesResult;
  } | null>(null);

  useEffect(() => {
    let live = true;
    listJournalEntries(journal, itemId).then(
      (entries) => {
        if (live) setSettled({ key, result: { status: 'ready', entries } });
      },
      () => {
        if (live) setSettled({ key, result: { status: 'error' } });
      },
    );
    return () => {
      live = false;
    };
  }, [journal, itemId, key]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const update = useCallback(
    (change: (entries: readonly JournalEntry[]) => readonly JournalEntry[]) =>
      setSettled((prev) =>
        prev?.result.status === 'ready'
          ? { ...prev, result: { status: 'ready', entries: change(prev.result.entries) } }
          : prev,
      ),
    [],
  );
  const result = settled?.key === key ? settled.result : LOADING;
  return { ...result, retry, update };
}
