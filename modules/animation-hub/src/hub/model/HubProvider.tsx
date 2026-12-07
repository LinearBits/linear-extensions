import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { addProblemAnimation, openAuthoringSession, runBuild } from '../api/saveApi';
import { useHubActivity } from './useHubActivity';
import { useHubFilters } from './useHubFilters';
import { useDock } from '../dock/DockProvider';
import { SLOT_IDS } from '../dock/dockTypes';
import { formatSeconds } from './format';
import { useHubLinkSync, useOpeningFilters } from './hubUrl';
import { saveFailureStatus, isAuthFailure, variantId } from './serverErrors';
import { invalidateLoadedAnimation, SAVE_URL, useCatalog } from './useCatalog';
import { useHubSelection } from './useHubSelection';
import { useSourceEditor } from './useSourceEditor';
import type { HubContextValue } from './types';

const HubContext = createContext<HubContextValue | null>(null);
type HubBrowseValue = Pick<
  HubContextValue,
  | 'animations'
  | 'visible'
  | 'byId'
  | 'loading'
  | 'loadFailed'
  | 'reload'
  | 'selectedId'
  | 'select'
  | 'filters'
  | 'setSort'
  | 'clearFilters'
  | 'filtersActive'
  | 'tierCounts'
  | 'difficultyCounts'
  | 'topTags'
  | 'setTier'
  | 'setDifficulty'
  | 'toggleTag'
  | 'previewNonce'
  | 'selected'
  | 'siblings'
  | 'selectedProblemId'
  | 'selectedProblem'
  | 'addVariant'
  | 'addingVariant'
  | 'serverStatus'
>;
const HubBrowseContext = createContext<HubBrowseValue | null>(null);

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used within <HubProvider>');
  return ctx;
}

/** The catalog-and-selection slice; editor keystrokes never re-render its readers. */
export function useHubBrowse(): HubBrowseValue {
  const ctx = useContext(HubBrowseContext);
  if (!ctx) throw new Error('useHubBrowse must be used within <HubProvider>');
  return ctx;
}

export function HubProvider({ children }: { children: ReactNode }) {
  const { dock } = useDock();
  const editorActive = SLOT_IDS.some((slotId) => {
    const slot = dock.slots[slotId];
    return slot.active === 'editor' && (slotId === 'main' || !slot.collapsed);
  });
  const { status, activity, pushLog } = useHubActivity();
  const { animations, problems, loading, loadFailed, serverStatus, setServerStatus, reload } =
    useCatalog(pushLog);
  const openingFilters = useOpeningFilters();
  const { selectedId, select, byId, selected, selectedProblem, selectedProblemId, siblings } =
    useHubSelection(animations, problems);
  const selectedProblemIdRef = useRef(selectedProblemId);
  selectedProblemIdRef.current = selectedProblemId;
  const [addingVariant, setAddingVariant] = useState(false);
  const [building, setBuilding] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);
  const bumpPreview = useCallback(() => setPreviewNonce((n) => n + 1), []);

  const {
    visible,
    filters,
    setQuery,
    setSort,
    clearFilters,
    filtersActive,
    tierCounts,
    difficultyCounts,
    topTags,
    setTier,
    setDifficulty,
    toggleTag,
    adoptFilters,
  } = useHubFilters(animations, openingFilters);
  useHubLinkSync(filters, adoptFilters);

  const selectRelative = useCallback(
    (delta: number) => {
      if (!visible.length) return;
      const idx = selectedId ? visible.findIndex((a) => a.id === selectedId) : -1;
      const next =
        idx < 0
          ? delta > 0
            ? 0
            : visible.length - 1
          : (idx + delta + visible.length) % visible.length;
      select(visible[next]?.id ?? null);
    },
    [visible, selectedId, select],
  );

  const {
    source,
    setSource,
    sourcePath,
    dirty,
    sourceLoading,
    sourceReadOnly,
    saving,
    save,
    saveConflict,
    resolveConflict,
    resetSources,
  } = useSourceEditor({
    selectedId,
    editorActive,
    animations,
    pushLog,
    reload,
    setServerStatus,
    onSaved: bumpPreview,
  });

  const connectAuthoring = useCallback(async () => {
    try {
      await openAuthoringSession(SAVE_URL);
      resetSources();
      await reload();
      pushLog('Authoring session connected', 'good');
    } catch (err) {
      setServerStatus('error');
      pushLog(`Authoring connection failed: ${String(err)}`, 'bad');
    }
  }, [pushLog, reload, resetSources, setServerStatus]);

  const publish = useCallback(async () => {
    if (building) return;
    setBuilding(true);
    pushLog('Rebuilding the animation catalog…', 'info');
    try {
      const result = await runBuild(SAVE_URL);
      setServerStatus('online');
      if (result.ok) {
        const secs = result.durationMs ? ` in ${formatSeconds(result.durationMs)}` : '';
        pushLog(`Catalog rebuilt${secs}`, 'good', result.output);
        try {
          await invalidateLoadedAnimation();
          bumpPreview();
          await reload();
        } catch (err) {
          pushLog(`Catalog rebuilt — preview refresh failed: ${String(err)}`, 'warn');
        }
      } else {
        pushLog('Catalog rebuild failed — see build output', 'bad', result.output);
      }
    } catch (err) {
      const msg = String(err);
      setServerStatus(isAuthFailure(msg) ? 'error' : 'offline');
      pushLog(`Catalog rebuild failed: ${msg}`, 'bad');
    } finally {
      setBuilding(false);
    }
  }, [building, pushLog, reload, setServerStatus, bumpPreview]);

  const addVariant = useCallback(
    async (label: string): Promise<boolean> => {
      const pid = selectedProblemIdRef.current;
      if (!pid || addingVariant) return false;
      const animationId = variantId(pid, label);
      setAddingVariant(true);
      pushLog(`Adding animation "${animationId}" to ${pid}…`, 'info');
      try {
        try {
          await addProblemAnimation(SAVE_URL, pid, animationId, label.trim() || 'Variant');
          setServerStatus('online');
        } catch (err) {
          const msg = String(err);
          const failure = saveFailureStatus(msg);
          if (failure) setServerStatus(failure);
          pushLog(`Add animation failed: ${msg}`, 'bad');
          return false;
        }
        try {
          const built = await runBuild(SAVE_URL);
          await invalidateLoadedAnimation();
          await reload();
          if (built.ok) {
            select(animationId);
            pushLog(`Added "${animationId}"`, 'good');
          } else {
            pushLog(
              `Added "${animationId}" on disk — manifest build busy, click Rebuild to build it`,
              'warn',
              built.output,
            );
          }
        } catch (err) {
          pushLog(
            `Added "${animationId}" on disk — catalog refresh failed: ${String(err)}`,
            'warn',
          );
        }
        return true;
      } finally {
        setAddingVariant(false);
      }
    },
    [addingVariant, pushLog, reload, select, setServerStatus],
  );

  const browseValue = useMemo<HubBrowseValue>(
    () => ({
      animations,
      visible,
      byId,
      loading,
      loadFailed,
      reload,
      selectedId,
      select,
      filters,
      setSort,
      clearFilters,
      filtersActive,
      tierCounts,
      difficultyCounts,
      topTags,
      setTier,
      setDifficulty,
      toggleTag,
      previewNonce,
      selected,
      siblings,
      selectedProblemId,
      selectedProblem,
      addVariant,
      addingVariant,
      serverStatus,
    }),
    [
      animations,
      visible,
      byId,
      loading,
      loadFailed,
      reload,
      selectedId,
      select,
      filters,
      setSort,
      clearFilters,
      filtersActive,
      tierCounts,
      difficultyCounts,
      topTags,
      setTier,
      setDifficulty,
      toggleTag,
      previewNonce,
      selected,
      siblings,
      selectedProblemId,
      selectedProblem,
      addVariant,
      addingVariant,
      serverStatus,
    ],
  );

  // Everything the browse slice has, plus the editor, authoring and log state.
  const value = useMemo<HubContextValue>(
    () => ({
      ...browseValue,
      connectAuthoring,
      status,
      selectRelative,
      setQuery,
      source,
      setSource,
      sourcePath,
      dirty,
      sourceLoading,
      sourceReadOnly,
      saving,
      save,
      saveConflict,
      resolveConflict,
      building,
      publish,
      activity,
      problems,
    }),
    [
      browseValue,
      connectAuthoring,
      status,
      selectRelative,
      setQuery,
      source,
      setSource,
      sourcePath,
      dirty,
      sourceLoading,
      sourceReadOnly,
      saving,
      save,
      saveConflict,
      resolveConflict,
      building,
      publish,
      activity,
      problems,
    ],
  );

  return (
    <HubContext.Provider value={value}>
      <HubBrowseContext.Provider value={browseValue}>{children}</HubBrowseContext.Provider>
    </HubContext.Provider>
  );
}
