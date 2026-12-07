import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnimationMeta } from '@linear-anim/runtime';
import { fetchAnimationSource, runBuild, saveAnimationSource } from '../api/saveApi';
import { clearDraft, flushQueuedDrafts, loadDraft, queueDraftSave } from './draftStore';
import { getCachedSource, setCachedSource, type SourceBuffer } from './sourceCache';
import { isStaleSave, saveFailureStatus } from './serverErrors';
import { invalidateLoadedAnimation, SAVE_URL } from './useCatalog';
import type { PushLog } from './useHubActivity';
import type { ServerStatus } from './types';

type SaveConflict = { id: string; theirs: string; path: string | null; revision: string };

interface SourceEditorOptions {
  selectedId: string | null;
  /** Source is fetched only while an Editor panel is showing. */
  editorActive: boolean;
  animations: AnimationMeta[];
  pushLog: PushLog;
  reload: () => Promise<void>;
  setServerStatus: (status: ServerStatus) => void;
  /** A save landed on disk; the preview should load the new plugin. */
  onSaved: () => void;
}

/**
 * The selected animation's plugin source: fetch, per-animation buffers that
 * survive switching away, offline drafts, save with stale-revision conflicts.
 */
export function useSourceEditor({
  selectedId,
  editorActive,
  animations,
  pushLog,
  reload,
  setServerStatus,
  onSaved,
}: SourceEditorOptions) {
  const [source, setSourceState] = useState('');
  const [savedSource, setSavedSource] = useState('');
  const [sourcePath, setSourcePath] = useState<string | null>(null);
  const [sourceRevision, setSourceRevision] = useState<string | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<SaveConflict | null>(null);
  const [authNonce, setAuthNonce] = useState(0);

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const sourceCache = useRef(new Map<string, SourceBuffer>());
  const [sourceOwner, setSourceOwner] = useState<string | null>(null);
  // The animation whose source could not be fetched. Its buffer shows the
  // "authoring is off" notice but stays unowned, so it is never cached, queued
  // as a draft, marked dirty or saved.
  const [unavailableFor, setUnavailableFor] = useState<string | null>(null);
  const dirty = sourceOwner === selectedId && source !== savedSource;

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushQueuedDrafts();
    };
    window.addEventListener('beforeunload', flushQueuedDrafts);
    window.addEventListener('pagehide', flushQueuedDrafts);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushQueuedDrafts);
      window.removeEventListener('pagehide', flushQueuedDrafts);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushQueuedDrafts();
    };
  }, []);

  useEffect(() => {
    if (!editorActive) return;
    flushQueuedDrafts();
    if (!selectedId) {
      setSourceOwner(null);
      setUnavailableFor(null);
      setSourceState('');
      setSavedSource('');
      setSourcePath(null);
      setSourceRevision(null);
      setSourceLoading(false);
      return;
    }
    const cached = getCachedSource(sourceCache.current, selectedId);
    if (cached) {
      setSourceOwner(selectedId);
      setUnavailableFor(null);
      setSourceState(cached.source);
      setSavedSource(cached.saved);
      setSourcePath(cached.path);
      setSourceRevision(cached.revision);
      setSourceLoading(false);
      return;
    }
    setSourceOwner(null);
    setUnavailableFor(null);
    const draft = loadDraft(selectedId);
    const controller = new AbortController();
    let cancelled = false;
    setSourceLoading(true);
    void (async () => {
      try {
        const data = await fetchAnimationSource(SAVE_URL, selectedId, controller.signal);
        if (cancelled) return;
        const disk = data.source ?? '// Source not found on disk — create it via Save.';
        setSourceOwner(selectedId);
        // Prefer a local dirty draft when it diverges from what's on disk.
        if (draft && draft.source !== disk) {
          setSourceState(draft.source);
          setSavedSource(disk);
          setSourcePath(data.path ?? draft.path);
          // The displayed saved snapshot may advance after a reload. The draft
          // still needs its original revision until the author resolves a conflict.
          const revision = draft.revision;
          setSourceRevision(revision);
          setCachedSource(sourceCache.current, selectedId, {
            source: draft.source,
            saved: disk,
            path: data.path ?? draft.path,
            revision,
          });
          pushLog(`Restored unsaved draft for ${selectedId}`, 'warn');
        } else {
          setSourceState(disk);
          setSavedSource(disk);
          setSourcePath(data.path);
          setSourceRevision(data.revision);
          setCachedSource(sourceCache.current, selectedId, {
            source: disk,
            saved: disk,
            path: data.path,
            revision: data.revision,
          });
          clearDraft(selectedId);
        }
      } catch {
        if (cancelled) return;
        if (draft) {
          setSourceOwner(selectedId);
          setSourceState(draft.source);
          setSavedSource(draft.saved);
          setSourcePath(draft.path);
          setSourceRevision(draft.revision);
          setCachedSource(sourceCache.current, selectedId, draft);
          pushLog(`Restored offline draft for ${selectedId}`, 'warn');
        } else {
          setSourceOwner(null);
          setUnavailableFor(selectedId);
          const msg =
            '// Authoring is off. Sign in, and start the Pad API with AUTHORING_ENABLED=true.';
          setSourceState(msg);
          setSavedSource(msg);
          setSourcePath(null);
          setSourceRevision(null);
        }
      } finally {
        if (!cancelled) setSourceLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [editorActive, selectedId, pushLog, authNonce]);

  /** A new authoring session: keep queued drafts, then refetch every source. */
  const resetSources = useCallback(() => {
    flushQueuedDrafts();
    sourceCache.current.clear();
    setAuthNonce((value) => value + 1);
  }, []);

  useEffect(() => {
    if (selectedId && sourceOwner === selectedId && !sourceLoading) {
      const buf = { source, saved: savedSource, path: sourcePath, revision: sourceRevision };
      setCachedSource(sourceCache.current, selectedId, buf);
      queueDraftSave(selectedId, { ...buf, updatedAt: Date.now() }, (id) =>
        pushLog(`Unsaved edits to ${id} could not be kept for a reload — save them`, 'warn'),
      );
    }
  }, [
    selectedId,
    sourceOwner,
    source,
    savedSource,
    sourcePath,
    sourceRevision,
    sourceLoading,
    pushLog,
  ]);

  useEffect(() => {
    for (const [id, buf] of sourceCache.current) {
      if (id !== selectedIdRef.current && buf.source === buf.saved) sourceCache.current.delete(id);
    }
  }, [animations]);

  const sourceOwnerRef = useRef(sourceOwner);
  sourceOwnerRef.current = sourceOwner;
  const setSource = useCallback((s: string) => {
    if (!selectedIdRef.current || sourceOwnerRef.current !== selectedIdRef.current) return;
    setSourceState(s);
  }, []);

  // Keep mine: the newer file's revision, used as the base for one save.
  const keepMineRevision = useRef<string | null>(null);
  const save = useCallback(async () => {
    const id = selectedId;
    const override = keepMineRevision.current;
    keepMineRevision.current = null;
    // A clean buffer has nothing to write — and when the source fetch failed it
    // holds a placeholder comment that must never reach the file on disk.
    if (!id || sourceOwner !== id || saving || source === savedSource) return;
    const payload = source;
    const baseRevision = override ?? sourceRevision;
    setSaving(true);
    setConflict(null);
    try {
      let res: Awaited<ReturnType<typeof saveAnimationSource>>;
      try {
        res = await saveAnimationSource(SAVE_URL, id, payload, baseRevision);
      } catch (err) {
        const msg = String(err);
        const failure = saveFailureStatus(msg);
        if (failure) setServerStatus(failure);
        pushLog(`Save failed: ${msg}`, 'bad');
        // Retrying with the same base revision fails forever: fetch the file as
        // it is now so the author can keep theirs or take the disk copy.
        if (isStaleSave(msg)) {
          try {
            const data = await fetchAnimationSource(SAVE_URL, id);
            setConflict({
              id,
              theirs: data.source ?? '',
              path: data.path,
              revision: data.revision,
            });
            pushLog(
              `${id} changed on disk since you loaded it — keep yours or take theirs`,
              'warn',
            );
          } catch (fetchErr) {
            pushLog(`Could not load the newer ${id} source: ${String(fetchErr)}`, 'bad');
          }
        }
        return;
      }
      // Edits typed while the request was in flight are newer than the payload;
      // when the author has already moved to another animation they live only in
      // the cache, so keep them as a draft over the new saved snapshot.
      const latest = sourceCache.current.get(id)?.source ?? payload;
      const buffer = { source: latest, saved: payload, path: res.path, revision: res.revision };
      setCachedSource(sourceCache.current, id, buffer);
      if (latest === payload) clearDraft(id);
      else queueDraftSave(id, { ...buffer, updatedAt: Date.now() });
      setServerStatus('online');
      pushLog(`Saved ${res.path}`, 'good');
      if (selectedIdRef.current === id) {
        setSavedSource(payload);
        setSourcePath(res.path);
        setSourceRevision(res.revision);
      }
      setSaving(false);
      // The file is on disk now; a failure below is a refresh problem, not a
      // failed save, and must not flip the server to offline.
      try {
        await invalidateLoadedAnimation(id);
        onSaved();
        // Refresh catalog so scaffolded ids appear.
        const built = await runBuild(SAVE_URL);
        if (built.ok) {
          await reload();
          pushLog('Catalog refreshed', 'info');
        } else {
          pushLog('Saved on disk — catalog rebuild busy; Rebuild when ready', 'warn', built.output);
        }
      } catch (err) {
        pushLog(`Saved on disk — catalog refresh failed: ${String(err)}`, 'warn');
      }
    } finally {
      setSaving(false);
    }
  }, [
    selectedId,
    sourceOwner,
    source,
    savedSource,
    sourceRevision,
    saving,
    pushLog,
    reload,
    setServerStatus,
    onSaved,
  ]);

  const activeConflict = conflict && conflict.id === selectedId ? conflict : null;
  const resolveConflict = useCallback(
    async (choice: 'mine' | 'theirs') => {
      const c = activeConflict;
      if (!c) return;
      setConflict(null);
      if (choice === 'mine') {
        keepMineRevision.current = c.revision;
        await save();
        return;
      }
      const buffer = { source: c.theirs, saved: c.theirs, path: c.path, revision: c.revision };
      setCachedSource(sourceCache.current, c.id, buffer);
      clearDraft(c.id);
      setSourceState(c.theirs);
      setSavedSource(c.theirs);
      setSourcePath(c.path);
      setSourceRevision(c.revision);
      pushLog(`Took the version on disk for ${c.id}`, 'info');
    },
    [activeConflict, save, pushLog],
  );

  return {
    source: sourceOwner === selectedId || unavailableFor === selectedId ? source : '',
    setSource,
    sourcePath: sourceOwner === selectedId ? sourcePath : null,
    dirty,
    sourceLoading:
      sourceLoading ||
      (editorActive && !!selectedId && sourceOwner !== selectedId && unavailableFor !== selectedId),
    sourceReadOnly: sourceOwner !== selectedId && unavailableFor === selectedId,
    saving,
    save,
    saveConflict: activeConflict !== null,
    resolveConflict,
    resetSources,
  };
}
