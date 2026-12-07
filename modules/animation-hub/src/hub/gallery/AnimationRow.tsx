import { memo } from 'react';
import type { AnimationMeta } from '@linear-anim/runtime';
import { tierMeta, difficultyTone } from '../model/tierMeta';
import { Chip } from '../ui/primitives';
import { TierBadge } from '../ui/badges';
import { cn } from '../ui/cn';

// One template for the header and every row so the columns always line up.
// Tier and tags drop out as the panel narrows (the scroller is an @container).
function columns(showTags: boolean): string {
  return cn(
    'grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_5.5rem] @md:grid-cols-[minmax(0,1fr)_8.5rem_5.5rem]',
    showTags && '@2xl:grid-cols-[minmax(0,1fr)_8.5rem_5.5rem_minmax(0,16rem)]',
  );
}

export function AnimationRowHeader({ showTags }: { showTags: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        columns(showTags),
        'px-3 pb-2 text-[10px] font-semibold uppercase tracking-wide text-ink3',
      )}
    >
      <span>Animation</span>
      <span className="hidden @md:block">Tier</span>
      <span>Difficulty</span>
      {showTags && <span className="hidden @2xl:block">Tags</span>}
    </div>
  );
}

/** The compact-list counterpart of AnimationCard: same data, one aligned row. */
export const AnimationRow = memo(function AnimationRow({
  meta,
  selected,
  onOpen,
  showTags,
}: {
  meta: AnimationMeta;
  selected: boolean;
  onOpen: (id: string) => void;
  showTags: boolean;
}) {
  const tier = tierMeta(meta.tier);
  return (
    <button
      type="button"
      onClick={() => onOpen(meta.id)}
      aria-pressed={selected}
      aria-label={`${meta.title} — ${tier.label}, ${meta.difficulty || 'unrated'}`}
      className={cn(
        columns(showTags),
        'w-full rounded-lg border px-3 py-2 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70',
        selected
          ? 'border-accent/60 bg-accent/10'
          : 'border-transparent hover:border-edge hover:bg-panel',
      )}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{meta.title}</span>
        <span className="block truncate font-mono text-[10px] text-ink3">{meta.id}</span>
      </span>
      <span className="hidden @md:block">
        <TierBadge tier={meta.tier} />
      </span>
      <span>
        {meta.difficulty ? (
          <Chip tone={difficultyTone(meta.difficulty)}>{meta.difficulty}</Chip>
        ) : (
          <span className="text-[11px] text-ink3">—</span>
        )}
      </span>
      {showTags && (
        <span className="hidden min-w-0 gap-1 overflow-hidden @2xl:flex">
          {meta.tags?.slice(0, 3).map((t) => (
            <Chip key={t} tone="ink3" className="shrink-0">
              {t}
            </Chip>
          ))}
        </span>
      )}
    </button>
  );
});
