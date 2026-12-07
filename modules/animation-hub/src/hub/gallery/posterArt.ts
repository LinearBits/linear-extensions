import type { AnimationMeta } from '@linear-anim/runtime';
import { tierMeta } from '../model/tierMeta';
import type { MotifKind } from './motifs';

/** Deterministic 32-bit string hash (FNV-1a-ish). */
function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const MOTIF_RULES: Array<[RegExp, MotifKind]> = [
  [/sort|bubble|merge|quick|heap-?sort|array/, 'bars'],
  [/graph|bfs|dfs|dijkstra|topolog|network|edge|node-graph/, 'graph'],
  [/\btree\b|binary-?tree|bst|trie|segment/, 'tree'],
  [/\bdp\b|dynamic|matrix|grid|2d|knapsack|subsequence/, 'grid'],
  [/string|text|char|rune|palindrome|substring/, 'string'],
  [/stack/, 'stack'],
  [/queue|deque|ring-?buffer/, 'queue'],
  [/hash|hashmap|dict|bucket|\bmap\b|\bset\b/, 'hash'],
  [/linked|list|pointer-list/, 'list'],
  [/heap|priority/, 'heap'],
  [/math|number|bit|gcd|prime|modul|arith/, 'math'],
  [/concurren|channel|goroutine|async|rtb|bid|protocol|pipeline|flow|select|worker/, 'flow'],
  [/two-?pointer|sliding|window|binary-?search|\bsearch\b/, 'pointer'],
];

function motifFor(meta: Pick<AnimationMeta, 'tags' | 'id' | 'category' | 'title'>): MotifKind {
  const haystack = [meta.id, meta.category ?? '', meta.title, ...(meta.tags ?? [])]
    .join(' ')
    .toLowerCase();
  for (const [re, kind] of MOTIF_RULES) if (re.test(haystack)) return kind;
  return 'waveform';
}

export interface Poster {
  /** CSS background image — a layered mesh gradient. */
  background: string;
  motif: MotifKind;
  seed: number;
  /** Tier accent as an `r g b` triplet. */
  tierRgb: string;
  /** Secondary hue derived from the id. */
  hue: number;
}

export function posterFor(meta: AnimationMeta): Poster {
  const seed = hashString(meta.id);
  const hue = seed % 360;
  const { rgb } = tierMeta(meta.tier);
  const angle = 90 + (seed % 120);
  const secondary = `hsl(${hue} 68% 56%)`;
  const tertiary = `hsl(${(hue + 40) % 360} 60% 48%)`;
  const background = [
    `radial-gradient(120% 130% at 14% 6%, rgb(${rgb} / 0.55), transparent 58%)`,
    `radial-gradient(120% 120% at 88% 96%, ${secondary} 0%, transparent 52%)`,
    `radial-gradient(90% 90% at 60% 40%, ${tertiary} 0%, transparent 45%)`,
    `linear-gradient(${angle}deg, rgb(10 10 16 / 0.86), rgb(20 20 30 / 0.94))`,
  ].join(', ');
  return { background, motif: motifFor(meta), seed, tierRgb: rgb, hue };
}
