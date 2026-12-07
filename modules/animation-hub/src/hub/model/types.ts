import type { AnimationMeta, ProblemMeta } from '@linear-anim/runtime';

export type { AnimationMeta };

export type SortKey = 'title' | 'difficulty' | 'tier' | 'id';

export type ServerStatus = 'unknown' | 'online' | 'offline' | 'error';

export interface HubFilters {
  query: string;
  tier: string; // 'all' | tier id
  difficulty: string; // 'all' | 'Easy' | 'Medium' | 'Hard'
  tags: string[];
  sort: SortKey;
}

export const DEFAULT_FILTERS: HubFilters = {
  query: '',
  tier: 'all',
  difficulty: 'all',
  tags: [],
  sort: 'tier',
};

export interface TagFacet {
  tag: string;
  count: number;
}

export type ActivityLevel = 'info' | 'good' | 'warn' | 'bad';

export interface ActivityEntry {
  id: number;
  time: number;
  level: ActivityLevel;
  msg: string;
  /** Optional build/console output attached to the entry. */
  detail?: string;
}

export interface HubContextValue {
  /* data */
  animations: AnimationMeta[];
  visible: AnimationMeta[];
  byId: Map<string, AnimationMeta>;
  loading: boolean;
  /** Neither the save-server nor the bundled manifest returned a catalog. */
  loadFailed: boolean;
  serverStatus: ServerStatus;
  connectAuthoring: () => Promise<void>;
  status: string;
  /* selection */
  selectedId: string | null;
  selected: AnimationMeta | null;
  select: (id: string | null) => void;
  selectRelative: (delta: number) => void;
  /* filters */
  filters: HubFilters;
  setQuery: (q: string) => void;
  setTier: (t: string) => void;
  setDifficulty: (d: string) => void;
  toggleTag: (tag: string) => void;
  setSort: (s: SortKey) => void;
  clearFilters: () => void;
  filtersActive: boolean;
  tierCounts: Record<string, number>;
  difficultyCounts: Record<string, number>;
  topTags: TagFacet[];
  /* source editing */
  source: string;
  setSource: (s: string) => void;
  sourcePath: string | null;
  dirty: boolean;
  sourceLoading: boolean;
  /** The source could not be fetched; the editor shows a notice that takes no edits. */
  sourceReadOnly: boolean;
  saving: boolean;
  save: () => Promise<void>;
  /** The last save was refused because the file changed on disk since it loaded. */
  saveConflict: boolean;
  /** Write this buffer over the newer file, or replace the buffer with it. */
  resolveConflict: (choice: 'mine' | 'theirs') => Promise<void>;
  reload: () => Promise<void>;
  /* authoring / publish */
  building: boolean;
  publish: () => Promise<void>;
  /* problems & variants (a problem owns an ordered animations[] list) */
  problems: ProblemMeta[];
  /** Problem the selected animation belongs to (its own id when 1:1). */
  selectedProblemId: string | null;
  /** The problem meta for the selection (null for a plain 1:1 animation). */
  selectedProblem: ProblemMeta | null;
  /** The selected animation's sibling animations (its problem's variants). */
  siblings: AnimationMeta[];
  addingVariant: boolean;
  /** Resolves false when nothing was added on disk. */
  addVariant: (label: string) => Promise<boolean>;
  /** Bumped whenever the selected animation's source is re-saved, so the
   *  preview reloads the freshly-edited plugin. */
  previewNonce: number;
  activity: ActivityEntry[];
}
