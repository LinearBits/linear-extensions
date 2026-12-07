import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Film, LayoutGrid, List, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useHubBrowse } from '../model/HubProvider';
import { useHubPref } from '../model/useHubPref';
import { formatCount } from '../model/format';
import { AnimationCard } from '../gallery/AnimationCard';
import { AnimationRow, AnimationRowHeader } from '../gallery/AnimationRow';
import {
  Segmented,
  EmptyState,
  Button,
  PanelToolbar,
  type SegmentedOption,
} from '../ui/primitives';
import { Menu, MenuLabel, MenuToggle } from '../ui/Menu';
import { SettledStatus } from '../ui/SettledStatus';
import { CatalogLoadFailed, NoMatches } from '../ui/catalogStates';
import { cn } from '../ui/cn';
import type { SortKey } from '../model/types';

const PAGE = 60;

const SORTS: SegmentedOption<SortKey>[] = [
  { value: 'tier', label: 'Tier' },
  { value: 'title', label: 'A–Z' },
  { value: 'difficulty', label: 'Difficulty' },
];

const VIEWS = ['grid', 'list'] as const;
type GalleryView = (typeof VIEWS)[number];

const VIEW_OPTIONS: SegmentedOption<GalleryView>[] = [
  { value: 'grid', icon: LayoutGrid, title: 'Card grid' },
  { value: 'list', icon: List, title: 'Compact list' },
];

const GRID_ONLY = 'Card grid only';

function CardGrid({
  compact,
  hidden,
  children,
}: {
  compact: boolean;
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <ul
      aria-hidden={hidden}
      className={cn(
        'grid gap-(--hub-gap)',
        compact
          ? 'grid-cols-[repeat(auto-fill,minmax(min(100%,11.5rem),1fr))]'
          : 'grid-cols-[repeat(auto-fill,minmax(min(100%,14.5rem),1fr))]',
      )}
    >
      {children}
    </ul>
  );
}

function LoadingSkeleton({ view, compact }: { view: GalleryView; compact: boolean }) {
  if (view === 'list') {
    return (
      <ul aria-hidden className="flex flex-col gap-1">
        {Array.from({ length: 10 }, (_, i) => (
          <li
            key={i}
            className="h-12 animate-pulse rounded-lg border border-edge bg-panel2 motion-reduce:animate-none"
          />
        ))}
      </ul>
    );
  }
  return (
    <CardGrid compact={compact} hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <li
          key={i}
          className="aspect-[16/10] animate-pulse rounded-xl border border-edge bg-panel2 motion-reduce:animate-none"
        />
      ))}
    </CardGrid>
  );
}

export function GalleryPanel() {
  const {
    visible,
    animations,
    selectedId,
    select,
    filters,
    setSort,
    clearFilters,
    filtersActive,
    loading,
    loadFailed,
    reload,
  } = useHubBrowse();
  const [view, setView] = useHubPref<GalleryView>('gallery.view', 'grid', VIEWS);
  const [showTags, setShowTags] = useHubPref('gallery.showTags', true);
  const [hoverPreview, setHoverPreview] = useHubPref('gallery.hoverPreview', true);
  const [compact, setCompact] = useHubPref('gallery.compact', false);
  const [page, setPage] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Back to the first page when the filters change — not on every catalog
  // reload (each save/publish), which would throw the author off their page.
  useEffect(() => {
    setPage(0);
  }, [filters]);

  // Follow the selection once per change. Re-running on every new `visible`
  // array pulled the author back to the selected card's page after each reload.
  const followed = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId || followed.current === selectedId) return;
    const selectedIndex = visible.findIndex((animation) => animation.id === selectedId);
    if (selectedIndex < 0) return;
    followed.current = selectedId;
    setPage(Math.floor(selectedIndex / PAGE));
  }, [selectedId, visible]);

  const pageCount = Math.ceil(visible.length / PAGE);
  const currentPage = Math.min(page, Math.max(0, pageCount - 1));
  const shown = visible.slice(currentPage * PAGE, (currentPage + 1) * PAGE);
  const gridOnly = view === 'grid' ? undefined : GRID_ONLY;
  const shownOfTotal = `${formatCount(visible.length)} of ${formatCount(animations.length)}`;
  const rangeEnd = Math.min((currentPage + 1) * PAGE, visible.length);
  const pageRange = `${formatCount(currentPage * PAGE + 1)}–${formatCount(rangeEnd)} of ${formatCount(visible.length)}`;

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [currentPage]);

  let body: ReactNode;
  if (loading && animations.length === 0) {
    body = <LoadingSkeleton view={view} compact={compact} />;
  } else if (loadFailed && animations.length === 0) {
    body = <CatalogLoadFailed onRetry={() => void reload()} />;
  } else if (animations.length === 0) {
    body = (
      <EmptyState
        icon={Film}
        title="No animations yet"
        hint="Rebuild the catalog once animations exist on disk, then reload."
      >
        <Button size="sm" variant="outline" icon={RotateCcw} onClick={() => void reload()}>
          Reload catalog
        </Button>
      </EmptyState>
    );
  } else if (visible.length === 0 && filtersActive) {
    body = (
      <NoMatches
        query={filters.query}
        hint="Try loosening the search or filters."
        onClear={clearFilters}
      />
    );
  } else if (view === 'list') {
    body = (
      <>
        <AnimationRowHeader showTags={showTags} />
        <ul className="flex flex-col gap-1">
          {shown.map((meta) => (
            <li key={meta.id}>
              <AnimationRow
                meta={meta}
                selected={meta.id === selectedId}
                onOpen={select}
                showTags={showTags}
              />
            </li>
          ))}
        </ul>
      </>
    );
  } else {
    body = (
      <CardGrid compact={compact}>
        {shown.map((meta) => (
          <li key={meta.id}>
            <AnimationCard
              meta={meta}
              selected={meta.id === selectedId}
              onOpen={select}
              hoverPreview={hoverPreview}
              showTags={showTags}
            />
          </li>
        ))}
      </CardGrid>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelToolbar
        label="Gallery controls"
        start={
          <div className="flex min-w-0 items-baseline gap-2">
            <h2 className="text-sm font-semibold text-ink">Gallery</h2>
            <span className="text-xs tabular-nums text-ink3">
              {loading ? 'loading…' : shownOfTotal}
            </span>
            {animations.length > 0 && <SettledStatus text={shownOfTotal} />}
          </div>
        }
        end={
          <>
            <Segmented label="Sort by" options={SORTS} value={filters.sort} onChange={setSort} />
            <Segmented
              label="Gallery view"
              options={VIEW_OPTIONS}
              value={view}
              onChange={setView}
            />
            <Menu icon={SlidersHorizontal} label="Gallery options" align="end" width={248}>
              <MenuLabel>Gallery</MenuLabel>
              <MenuToggle checked={showTags} onChange={setShowTags}>
                Show tags
              </MenuToggle>
              <MenuToggle
                checked={hoverPreview}
                onChange={setHoverPreview}
                disabled={view !== 'grid'}
                hint={gridOnly ?? "Play a card's first frame on hover"}
              >
                Live preview on hover
              </MenuToggle>
              <MenuToggle
                checked={compact}
                onChange={setCompact}
                disabled={view !== 'grid'}
                hint={gridOnly}
              >
                Compact cards
              </MenuToggle>
            </Menu>
          </>
        }
      />

      <div ref={scrollRef} className="@container min-h-0 flex-1 overflow-auto p-(--hub-pad)">
        {body}
      </div>
      {pageCount > 1 && (
        <nav
          aria-label="Gallery pages"
          className="flex items-center justify-between gap-3 border-t border-edge px-(--hub-pad) py-2"
        >
          <Button size="sm" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0}>
            Previous
          </Button>
          <span className="text-xs tabular-nums text-ink3">{pageRange}</span>
          <SettledStatus text={pageRange} />
          <Button
            size="sm"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage >= pageCount - 1}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
