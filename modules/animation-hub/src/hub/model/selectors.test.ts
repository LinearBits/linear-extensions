import { describe, expect, it } from 'vitest';
import { applyFilters, countByDifficulty, countByTier } from './selectors';
import type { AnimationMeta } from './types';
import { DEFAULT_FILTERS } from './types';

const sample: AnimationMeta[] = [
  {
    id: 'a',
    title: 'Alpha',
    difficulty: 'Easy',
    tags: ['array'],
    summary: '',
    tier: 'curated',
    group: 'curated',
  },
  {
    id: 'b',
    title: 'Beta',
    difficulty: 'Hard',
    tags: ['graph'],
    summary: '',
    tier: 'prep',
    group: 'prep',
  },
];

describe('hub selectors', () => {
  it('filters by tier and query', () => {
    const out = applyFilters(sample, { ...DEFAULT_FILTERS, tier: 'prep', query: 'bet' });
    expect(out.map((a) => a.id)).toEqual(['b']);
  });

  it('counts tiers and difficulties', () => {
    expect(countByTier(sample).prep).toBe(1);
    expect(countByDifficulty(sample).Easy).toBe(1);
  });
});
