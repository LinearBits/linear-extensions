import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnimationMeta, ProblemMeta } from '@linear-anim/runtime';
import { apiServerHttpBase } from '@linearbits/shared/api';
import { fetchAnimations, loadLocalManifest } from '../api/saveApi';
import { countOf, formatCount } from './format';
import { isAuthFailure } from './serverErrors';
import type { PushLog } from './useHubActivity';
import type { ServerStatus } from './types';

export const SAVE_URL = apiServerHttpBase();

export async function invalidateLoadedAnimation(id?: string): Promise<void> {
  const { invalidateAnimation } = await import('@linear-anim/animations');
  invalidateAnimation(id);
}

/**
 * The animation catalog: live from the save-server, else the bundled manifest.
 * `loadFailed` is set only when neither source answered.
 */
export function useCatalog(pushLog: PushLog) {
  const [animations, setAnimations] = useState<AnimationMeta[]>([]);
  const [problems, setProblems] = useState<ProblemMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerStatus>('unknown');

  // Reloads overlap (mount, connect, save, rebuild); only the newest may land,
  // or a slow 401 from the first load overwrites the catalog Connect fetched.
  const reloadSeq = useRef(0);
  const reload = useCallback(async () => {
    const seq = ++reloadSeq.current;
    const stale = () => seq !== reloadSeq.current;
    setLoading(true);
    try {
      const m = await fetchAnimations(SAVE_URL);
      if (stale()) return;
      setAnimations(m.animations);
      setProblems(m.problems ?? []);
      setServerStatus('online');
      setLoadFailed(false);
      pushLog(`Loaded ${countOf(m.count ?? m.animations.length, 'animation')}`, 'good');
    } catch (err) {
      if (stale()) return;
      const unauthorized = isAuthFailure(String(err));
      setServerStatus(unauthorized ? 'error' : 'offline');
      try {
        const local = await loadLocalManifest();
        if (stale()) return;
        setAnimations(local.animations);
        setProblems(local.problems ?? []);
        setLoadFailed(false);
        const loaded = formatCount(local.count ?? local.animations.length);
        pushLog(
          unauthorized
            ? `Save-server rejected auth · loaded ${loaded} from bundled manifest`
            : `Save-server offline · loaded ${loaded} from bundled manifest`,
          'warn',
        );
      } catch {
        if (!stale()) setLoadFailed(true);
        pushLog(
          unauthorized
            ? 'Save-server rejected auth and no bundled manifest available'
            : 'Save-server offline and no bundled manifest available',
          'bad',
        );
      }
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [pushLog]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { animations, problems, loading, loadFailed, serverStatus, setServerStatus, reload };
}
