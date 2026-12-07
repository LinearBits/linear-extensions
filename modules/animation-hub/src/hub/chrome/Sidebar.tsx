import type { ReactNode } from 'react';
import { Layers, ListFilter, X } from 'lucide-react';
import { useHubBrowse } from '../model/HubProvider';
import { useDock } from '../dock/DockProvider';
import { tierMeta, difficultyTone } from '../model/tierMeta';
import { countOf, formatCount } from '../model/format';
import { Chip, FOCUS_RING, IconButton } from '../ui/primitives';
import { HubSection } from '../ui/Section';
import { TagToggle } from '../ui/badges';
import { cn } from '../ui/cn';

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;

export function Sidebar({
  forceFull = false,
  onClose,
}: {
  forceFull?: boolean;
  /** Shown as a close button when the sidebar is the mobile filter drawer. */
  onClose?: () => void;
}) {
  const { dock } = useDock();
  if (dock.sidebarCollapsed && !forceFull) return <SidebarRail />;
  return <SidebarFull onClose={onClose} />;
}

function SidebarFull({ onClose }: { onClose: (() => void) | undefined }) {
  const {
    animations,
    tierCounts,
    difficultyCounts,
    topTags,
    filters,
    setTier,
    setDifficulty,
    toggleTag,
    clearFilters,
    filtersActive,
  } = useHubBrowse();

  const tierIds = Object.keys(tierCounts).sort(
    (a, b) => (tierCounts[b] ?? 0) - (tierCounts[a] ?? 0),
  );

  const activeTier = filters.tier === 'all' ? undefined : tierMeta(filters.tier).label;
  const activeDifficulty = filters.difficulty === 'all' ? undefined : filters.difficulty;
  const activeTags = filters.tags.length > 0 ? countOf(filters.tags.length, 'tag') : undefined;

  return (
    <aside aria-label="Library filters" className="flex h-full min-h-0 flex-col bg-panel">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-edge px-4">
        <Layers className="h-4 w-4 text-accent" aria-hidden />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink2">Library</h2>
        <span
          className="ms-auto font-mono text-[11px] tabular-nums text-ink3"
          title={countOf(animations.length, 'animation')}
        >
          {formatCount(animations.length)}
        </span>
        {onClose && <IconButton icon={X} label="Close filters" size="sm" onClick={onClose} />}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-(--hub-section-gap) overflow-auto px-3 py-4">
        <HubSection
          title="Collections"
          count={tierIds.length}
          prefKey="sidebar.collections"
          marker={activeTier}
        >
          <div className="flex flex-col gap-0.5">
            <TierRow
              label="All animations"
              count={animations.length}
              rgb="122 162 255"
              active={filters.tier === 'all'}
              onClick={() => setTier('all')}
              icon={<Layers className="h-3.5 w-3.5" aria-hidden />}
            />
            {tierIds.map((id) => {
              const meta = tierMeta(id);
              const Icon = meta.icon;
              return (
                <TierRow
                  key={id}
                  label={meta.label}
                  count={tierCounts[id] ?? 0}
                  rgb={meta.rgb}
                  active={filters.tier === id}
                  onClick={() => setTier(filters.tier === id ? 'all' : id)}
                  icon={<Icon className="h-3.5 w-3.5" aria-hidden />}
                />
              );
            })}
          </div>
        </HubSection>

        <HubSection title="Difficulty" prefKey="sidebar.difficulty" marker={activeDifficulty}>
          <div className="flex flex-wrap gap-1.5 px-1">
            {DIFFICULTIES.map((d) => {
              const count = difficultyCounts[d] ?? 0;
              const active = filters.difficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  disabled={count === 0 && !active}
                  onClick={() => setDifficulty(active ? 'all' : d)}
                  className={cn(
                    'rounded-md transition-opacity disabled:opacity-30',
                    FOCUS_RING,
                    !active && filters.difficulty !== 'all' && 'opacity-60',
                  )}
                >
                  <Chip
                    tone={active ? difficultyTone(d) : 'ink3'}
                    className={cn('cursor-pointer px-2 py-0.5', active && 'ring-1 ring-current')}
                  >
                    {d} · <span className="tabular-nums">{formatCount(count)}</span>
                  </Chip>
                </button>
              );
            })}
          </div>
        </HubSection>

        {topTags.length > 0 && (
          <HubSection
            title="Popular tags"
            count={topTags.length}
            prefKey="sidebar.tags"
            marker={activeTags}
          >
            <div className="flex flex-wrap gap-1.5 px-1">
              {topTags.map(({ tag, count }) => (
                <TagToggle
                  key={tag}
                  active={filters.tags.includes(tag)}
                  onClick={() => toggleTag(tag)}
                >
                  {tag} <span className="tabular-nums text-ink3">{formatCount(count)}</span>
                </TagToggle>
              ))}
            </div>
          </HubSection>
        )}
      </div>

      {filtersActive && (
        <div className="border-t border-edge p-3">
          <button
            type="button"
            onClick={clearFilters}
            className={cn(
              'flex min-h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-edge bg-panel2 py-1.5 text-xs text-ink2 transition-colors hover:border-bad/40 hover:text-bad',
              FOCUS_RING,
            )}
          >
            <X className="h-3.5 w-3.5" aria-hidden /> Clear filters
          </button>
        </div>
      )}
    </aside>
  );
}

function SidebarRail() {
  const { tierCounts, filters, setTier } = useHubBrowse();
  const tierIds = Object.keys(tierCounts);
  return (
    <aside
      aria-label="Library filters"
      className="flex h-full w-full flex-col items-center gap-1 bg-panel py-2"
    >
      <button
        type="button"
        title="All animations"
        aria-label="All animations"
        aria-pressed={filters.tier === 'all'}
        onClick={() => setTier('all')}
        className={cn(
          'grid h-8 w-8 place-items-center rounded-lg',
          FOCUS_RING,
          filters.tier === 'all'
            ? 'bg-accent/15 text-accent'
            : 'text-ink3 hover:bg-panelup hover:text-ink',
        )}
      >
        <ListFilter className="h-4 w-4" aria-hidden />
      </button>
      {tierIds.map((id) => {
        const meta = tierMeta(id);
        const Icon = meta.icon;
        const active = filters.tier === id;
        const label = `${meta.label} · ${formatCount(tierCounts[id] ?? 0)}`;
        return (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() => setTier(active ? 'all' : id)}
            className={cn(
              'grid h-8 w-8 place-items-center rounded-lg text-ink3 hover:bg-panelup hover:text-ink',
              FOCUS_RING,
              active && 'bg-panelup',
            )}
            style={active ? { color: `rgb(${meta.rgb})` } : undefined}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        );
      })}
    </aside>
  );
}

function TierRow({
  label,
  count,
  rgb,
  active,
  onClick,
  icon,
}: {
  label: string;
  count: number;
  rgb: string;
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'group flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start text-xs transition-colors',
        FOCUS_RING,
        active ? 'bg-panelup text-ink' : 'text-ink2 hover:bg-panel2 hover:text-ink',
      )}
    >
      <span
        className="grid h-6 w-6 shrink-0 place-items-center rounded-md"
        style={{ color: `rgb(${rgb})`, background: `rgb(${rgb} / ${active ? 0.16 : 0.1})` }}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span
        className={cn(
          'shrink-0 font-mono text-[10px] tabular-nums',
          active ? 'text-ink2' : 'text-ink3',
        )}
      >
        {formatCount(count)}
      </span>
    </button>
  );
}
