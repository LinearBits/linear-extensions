import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePlayer } from '@linear-anim/runtime/core/usePlayer';
import type { Frame, ProblemPlugin, SampleInput } from '@linear-anim/runtime/core/types';
import { recordBoundedFrames } from '@linear-anim/runtime/core/recordFrames';
import { useHubBrowse } from '../model/HubProvider';
import { useDock } from '../dock/DockProvider';
import { SLOT_IDS } from '../dock/dockTypes';

interface PreviewValue {
  id: string | null;
  previewNonce?: number;
  plugin: ProblemPlugin | null;
  loading: boolean;
  error: string | null;
  /** Reloads the plugin after a failed load; null when nothing failed to load. */
  retry: (() => void) | null;
  inputs: SampleInput[];
  inputIdx: number;
  setInputIdx: (i: number) => void;
  frames: Frame[];
  frame: Frame | undefined;
  player: ReturnType<typeof usePlayer>;
}

const PreviewContext = createContext<PreviewValue | null>(null);

/** The playback-free slice: it changes on load, not on every player tick. */
type PreviewSelection = Pick<PreviewValue, 'id' | 'previewNonce' | 'plugin' | 'loading' | 'frames'>;

const PreviewSelectionContext = createContext<PreviewSelection | null>(null);

export function usePreview(): PreviewValue {
  const ctx = useContext(PreviewContext);
  if (!ctx) throw new Error('usePreview must be used within <PreviewProvider>');
  return ctx;
}

/**
 * For consumers that never read the player — every gallery card — so a playing
 * preview does not re-render the whole gallery once per frame.
 */
export function usePreviewSelection(): PreviewSelection {
  const ctx = useContext(PreviewSelectionContext);
  if (!ctx) throw new Error('usePreviewSelection must be used within <PreviewProvider>');
  return ctx;
}

/**
 * Loads the plugin for the currently-selected animation and owns a single
 * playback player, shared by the Preview and Inspector panels so they never
 * drift out of sync.
 */
export function PreviewProvider({ children }: { children: ReactNode }) {
  const { selectedId, previewNonce } = useHubBrowse();
  const { dock } = useDock();
  const needsPreview = SLOT_IDS.some((slot) => {
    const state = dock.slots[slot];
    return (
      (slot === 'main' || !state.collapsed) &&
      (state.active === 'preview' || state.active === 'inspector')
    );
  });
  const [plugin, setPlugin] = useState<ProblemPlugin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [inputIdx, setInputIdx] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const inputOwner = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedId || !needsPreview) {
      setPlugin(null);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setPlugin(null);
    setLoading(true);
    setError(null);
    void import('@linear-anim/animations')
      .then(({ loadAnimation }) => loadAnimation(selectedId))
      .then((p) => {
        if (cancelled) return;
        setPlugin(p ?? null);
        // Reloading the same animation (a save, a publish, reopening the panel)
        // keeps the sample input the author was watching.
        const sameAnimation = inputOwner.current === selectedId;
        const count = p?.inputs.length ?? 0;
        inputOwner.current = selectedId;
        setInputIdx((index) => (sameAnimation && index < count ? index : 0));
        if (!p) setError(`No plugin registered for "${selectedId}"`);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // previewNonce forces a fresh load after an edit is saved/published.
  }, [selectedId, previewNonce, needsPreview, loadAttempt]);
  const retry = useCallback(() => setLoadAttempt((attempt) => attempt + 1), []);

  const inputs: SampleInput[] = plugin?.inputs ?? [];
  const input = inputs[inputIdx] ?? inputs[0];

  const recorded = useMemo(() => {
    if (!needsPreview || !plugin || !input)
      return { frames: [] as Frame[], recordError: null as string | null };
    try {
      return { frames: recordBoundedFrames(plugin, input.value), recordError: null };
    } catch (err) {
      return { frames: [] as Frame[], recordError: String(err) };
    }
  }, [needsPreview, plugin, input]);
  const frames = recorded.frames;
  const combinedError = error ?? recorded.recordError;

  const player = usePlayer(frames.length, frames);
  const frame = frames[player.index] ?? frames[0];
  const playingRef = useRef(player.isPlaying);
  playingRef.current = player.isPlaying;

  useEffect(() => {
    player.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, inputIdx, frames.length, previewNonce]);

  // Autoplay once from the top whenever a new animation/input resolves, so
  // selecting a card immediately *runs* it (it auto-stops at the last frame).
  const autoSig = `${selectedId}|${inputIdx}|${frames.length}|${previewNonce}`;
  const autoRef = useRef('');
  useEffect(() => {
    if (autoRef.current === autoSig) return;
    autoRef.current = autoSig;
    // Reduced motion: the selection still loads, but plays only when asked.
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (frames.length <= 1 || plugin?.meta.static || reducedMotion) return;
    const t = window.setTimeout(() => {
      if (!playingRef.current) player.togglePlay();
    }, 90);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSig]);

  const value: PreviewValue = {
    id: selectedId,
    previewNonce,
    plugin,
    loading,
    error: combinedError,
    retry: error ? retry : null,
    inputs,
    inputIdx,
    setInputIdx,
    frames,
    frame,
    player,
  };

  const selection = useMemo<PreviewSelection>(
    () => ({ id: selectedId, previewNonce, plugin, loading, frames }),
    [selectedId, previewNonce, plugin, loading, frames],
  );

  return (
    <PreviewSelectionContext.Provider value={selection}>
      <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>
    </PreviewSelectionContext.Provider>
  );
}
