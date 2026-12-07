import { useEffect, useRef, useState } from 'react';

const SETTLE_MS = 600;

/**
 * A screen-reader-only status that speaks `text` once it has stopped changing,
 * so a count that follows the search is read after typing pauses, not per key.
 * The first value is never announced: the visible text already shows it.
 */
export function SettledStatus({ text }: { text: string }) {
  const [announced, setAnnounced] = useState('');
  const initial = useRef<string | null>(text);

  useEffect(() => {
    if (initial.current === text) return;
    initial.current = null;
    const timer = window.setTimeout(() => setAnnounced(text), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  return (
    <span role="status" className="sr-only">
      {announced}
    </span>
  );
}
