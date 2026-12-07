import { Sparkles, DownloadCloud, Target, Layers, type LucideIcon } from 'lucide-react';

/**
 * Per-tier presentation. Data-driven so a new tier is one entry here — the
 * sidebar, poster art, chips and filters all read from this table.
 */
export interface TierMeta {
  id: string;
  label: string;
  /** rgb triplet, matches the CSS token convention. */
  rgb: string;
  icon: LucideIcon;
  blurb: string;
}

const TIER_META: Record<string, TierMeta> = {
  curated: {
    id: 'curated',
    label: 'Curated',
    rgb: '52 211 153',
    icon: Sparkles,
    blurb: 'Hand-picked flagship algorithms',
  },
  imported: {
    id: 'imported',
    label: 'Imported',
    rgb: '167 139 250',
    icon: DownloadCloud,
    blurb: 'Community & legacy migrations',
  },
  prep: {
    id: 'prep',
    label: 'Interview Prep',
    rgb: '251 113 133',
    icon: Target,
    blurb: 'Structured interview practice sets',
  },
};

const FALLBACK_TIER: TierMeta = {
  id: 'other',
  label: 'Other',
  rgb: '165 165 178',
  icon: Layers,
  blurb: 'Uncategorised animations',
};

export function tierMeta(tier: string | undefined): TierMeta {
  return (tier && TIER_META[tier]) || FALLBACK_TIER;
}

export type DifficultyTone = 'good' | 'warn' | 'bad' | 'ink3';

export function difficultyTone(difficulty: string | undefined): DifficultyTone {
  switch ((difficulty ?? '').toLowerCase()) {
    case 'easy':
      return 'good';
    case 'medium':
      return 'warn';
    case 'hard':
      return 'bad';
    default:
      return 'ink3';
  }
}

/** Ordinal used for sorting by difficulty. */
export function difficultyRank(difficulty: string | undefined): number {
  switch ((difficulty ?? '').toLowerCase()) {
    case 'easy':
      return 0;
    case 'medium':
      return 1;
    case 'hard':
      return 2;
    default:
      return 3;
  }
}
