import type { AnimationMeta } from '@linear-anim/runtime';
import { difficultyRank } from './tierMeta';
import type { HubFilters, SortKey, TagFacet } from './types';

/** Case-insensitive match against id, title, summary and tags. */
export function matchesQuery(a: AnimationMeta, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return (
    a.id.toLowerCase().includes(needle) ||
    a.title.toLowerCase().includes(needle) ||
    (a.summary?.toLowerCase().includes(needle) ?? false) ||
    (a.tags?.some((t) => t.toLowerCase().includes(needle)) ?? false)
  );
}

function compare(a: AnimationMeta, b: AnimationMeta, sort: SortKey): number {
  switch (sort) {
    case 'title':
      return a.title.localeCompare(b.title);
    case 'difficulty':
      return (
        difficultyRank(a.difficulty) - difficultyRank(b.difficulty) ||
        a.title.localeCompare(b.title)
      );
    case 'id':
      return a.id.localeCompare(b.id);
    case 'tier':
    default:
      return (
        (a.tier ?? '').localeCompare(b.tier ?? '') ||
        (a.category ?? '').localeCompare(b.category ?? '') ||
        a.title.localeCompare(b.title)
      );
  }
}

export function applyFilters(animations: AnimationMeta[], filters: HubFilters): AnimationMeta[] {
  const { query, tier, difficulty, tags, sort } = filters;
  const q = query.trim();
  const out = animations.filter((a) => {
    if (tier !== 'all' && a.tier !== tier) return false;
    if (difficulty !== 'all' && (a.difficulty ?? '') !== difficulty) return false;
    if (tags.length && !tags.every((t) => a.tags?.includes(t))) return false;
    return matchesQuery(a, q);
  });
  return out.sort((a, b) => compare(a, b, sort));
}

export function countByTier(animations: AnimationMeta[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of animations) out[a.tier] = (out[a.tier] ?? 0) + 1;
  return out;
}

export function countByDifficulty(animations: AnimationMeta[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of animations) {
    const d = a.difficulty || 'Unrated';
    out[d] = (out[d] ?? 0) + 1;
  }
  return out;
}

/** Most common tags within the given (already tier-scoped) set. */
export function topTags(animations: AnimationMeta[], limit = 24): TagFacet[] {
  const counts = new Map<string, number>();
  for (const a of animations) {
    for (const t of a.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}
