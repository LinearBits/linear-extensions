import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AnimationMeta, ProblemMeta } from '@linear-anim/runtime';

const SELECTED_KEY = 'animhub.selected';

function readStoredSelection(): string | null {
  // Storage access itself throws a SecurityError when site data is blocked.
  try {
    return localStorage.getItem(SELECTED_KEY) || null;
  } catch {
    return null;
  }
}

/**
 * The remembered selection and what it implies: its catalog entry, the problem
 * it belongs to and that problem's other animations (its variants).
 */
export function useHubSelection(animations: AnimationMeta[], problems: ProblemMeta[]) {
  const [selectedId, setSelectedId] = useState<string | null>(readStoredSelection);

  useEffect(() => {
    try {
      if (selectedId) localStorage.setItem(SELECTED_KEY, selectedId);
      else localStorage.removeItem(SELECTED_KEY);
    } catch {
      /* ignore */
    }
  }, [selectedId]);

  const byId = useMemo(() => new Map(animations.map((a) => [a.id, a])), [animations]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  const problemByAnimation = useMemo(() => {
    const map = new Map<string, ProblemMeta>();
    for (const p of problems) for (const aid of p.animations) map.set(aid, p);
    return map;
  }, [problems]);

  const selectedProblem = selectedId ? (problemByAnimation.get(selectedId) ?? null) : null;
  const selectedProblemId =
    selectedProblem?.id ?? (selected ? (selected.problemId ?? selected.id) : null);

  const siblings = useMemo<AnimationMeta[]>(() => {
    if (selectedProblem) {
      return selectedProblem.animations
        .map((aid) => byId.get(aid))
        .filter((a): a is AnimationMeta => !!a);
    }
    return selected ? [selected] : [];
  }, [selectedProblem, byId, selected]);

  const select = useCallback((id: string | null) => setSelectedId(id), []);

  return { selectedId, select, byId, selected, selectedProblem, selectedProblemId, siblings };
}
