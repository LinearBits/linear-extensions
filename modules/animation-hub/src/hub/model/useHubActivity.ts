import { useCallback, useRef, useState } from 'react';
import type { ActivityEntry, ActivityLevel } from './types';

export type PushLog = (msg: string, level?: ActivityLevel, detail?: string) => void;

const MAX_DETAIL_CHARS = 8_192;
const OMITTED_PREFIX = '[earlier output omitted]\n';

/** Shared activity log + status line for the Hub shell. */
export function useHubActivity() {
  const [status, setStatus] = useState('Starting up…');
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const activitySeq = useRef(0);

  const pushLog = useCallback<PushLog>((msg, level = 'info', detail) => {
    const entry: ActivityEntry = {
      id: (activitySeq.current += 1),
      time: Date.now(),
      level,
      msg,
      ...(detail === undefined
        ? {}
        : {
            detail:
              detail.length <= MAX_DETAIL_CHARS
                ? detail
                : OMITTED_PREFIX + detail.slice(-(MAX_DETAIL_CHARS - OMITTED_PREFIX.length)),
          }),
    };
    setStatus(msg);
    setActivity((prev) => [...prev.slice(-49), entry]);
  }, []);

  return { status, activity, pushLog };
}
