import { useCallback, useEffect, useState } from 'react';

export type Loaded<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'error'; readonly message: string };

const LOADING = { status: 'loading' } as const;

/**
 * Runs `load` (keep it stable with `useCallback`) and reports its result, plus a
 * `retry` that runs it again after a failure.
 */
export function useLoad<T>(load: () => Promise<T>): readonly [Loaded<T>, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    readonly load: () => Promise<T>;
    readonly attempt: number;
    readonly result: Loaded<T>;
  } | null>(null);

  useEffect(() => {
    let live = true;
    load().then(
      (data) => {
        if (live) setSettled({ load, attempt, result: { status: 'ready', data } });
      },
      (error: unknown) => {
        if (!live) return;
        const message = error instanceof Error ? error.message : String(error);
        setSettled({ load, attempt, result: { status: 'error', message } });
      },
    );
    return () => {
      live = false;
    };
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const current = settled?.load === load && settled.attempt === attempt;
  return [current ? settled.result : LOADING, retry];
}
