import { useDeferredValue, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { LayoutGrid, List, NotebookPen, SearchX } from 'lucide-react';
import { announce, Badge, Button, cn, EmptyState, Select, Skeleton } from '@linearbits/sdk/ui';
import { JournalSwitch, SearchField, ViewToggle, type ViewOption } from './controls';
import { ENTRY_SORTS, visibleEntries, type EntrySort } from './entryView';
import { formatNumber } from './format';
import { usePref } from './hooks';
import { JournalEntryCard, type EntryLayout } from './JournalEntryCard';
import type { JournalEntry } from './journalClient';
import { CardGrid, ITEM_GAP, LoadFailed, SectionCard, Toolbar } from './ui';

const SORT_KEY = 'pref.sort';
const SHOW_INVARIANTS_KEY = 'pref.show-invariants';
const LAYOUT_KEY = 'pref.entry-layout';

const SORT_OPTIONS: readonly { readonly value: EntrySort; readonly label: string }[] = [
  { value: 'recent', label: 'Recently updated' },
  { value: 'az', label: 'ID, A to Z' },
];

const LAYOUTS: readonly ViewOption<EntryLayout>[] = [
  { id: 'cards', label: 'Cards', icon: LayoutGrid },
  { id: 'list', label: 'List', icon: List },
];

const LAYOUT_IDS = LAYOUTS.map((option) => option.id);

function EntriesSkeleton() {
  return (
    <div role="status" aria-label="Loading entries" className={cn('flex flex-col', ITEM_GAP)}>
      <Skeleton className="h-9 w-full max-w-sm" />
      <CardGrid min="18rem">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-32 rounded-xl" />
        ))}
      </CardGrid>
    </div>
  );
}

/** Saved entries: search, sort and two layouts, with loading, empty and failed states. */
export function EntriesPanel({
  headingRef,
  status,
  entries,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: {
  /** The panel heading, which takes focus after a delete. */
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly status: 'loading' | 'ready' | 'error';
  readonly entries: readonly JournalEntry[];
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (entry: JournalEntry) => void;
  readonly onDelete: (entry: JournalEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const searchedFor = useDeferredValue(query);
  const [sort, setSort] = usePref<EntrySort>(SORT_KEY, 'recent', ENTRY_SORTS);
  const [showInvariants, setShowInvariants] = usePref(SHOW_INVARIANTS_KEY, true);
  const [layout, setLayout] = usePref<EntryLayout>(LAYOUT_KEY, 'cards', LAYOUT_IDS);
  const searchRef = useRef<HTMLInputElement>(null);
  const shown = useMemo(
    () => visibleEntries(entries, searchedFor, sort),
    [entries, searchedFor, sort],
  );
  const noMatches = status === 'ready' && entries.length > 0 && shown.length === 0;
  const needle = searchedFor.trim();

  useEffect(() => {
    if (noMatches) announce(`No entries match “${needle}”.`);
  }, [noMatches, needle]);

  const clearSearch = () => {
    setQuery('');
    searchRef.current?.focus();
  };

  const body = () => {
    if (status === 'loading') return <EntriesSkeleton />;
    if (status === 'error') {
      return (
        <LoadFailed
          title="Entries could not be loaded"
          hint="Check your connection, then try again."
          onRetry={onRetry}
        />
      );
    }
    if (entries.length === 0) {
      return (
        <EmptyState
          icon={<NotebookPen />}
          title="No journal entries yet"
          hint="Save an invariant here or from the Journal button inside Problem and Lesson Studio."
          action={
            <Button size="sm" variant="primary" onClick={onCreate}>
              Record a takeaway
            </Button>
          }
        />
      );
    }
    const items = shown.map((entry) => (
      <JournalEntryCard
        key={entry.itemId}
        entry={entry}
        layout={layout}
        showInvariant={showInvariants}
        onEdit={() => onEdit(entry)}
        onDelete={() => onDelete(entry)}
      />
    ));
    return (
      <div className={cn('flex flex-col', ITEM_GAP)}>
        <Toolbar
          label="Entry view"
          sticky
          start={
            <SearchField
              inputRef={searchRef}
              value={query}
              onChange={setQuery}
              label="Search entries"
              placeholder="Search IDs, takeaways and invariants"
              className="w-full sm:max-w-sm"
            />
          }
          end={
            <>
              <Select
                aria-label="Sort entries"
                value={sort}
                options={SORT_OPTIONS}
                className="w-auto"
                onChange={(event) => {
                  const next = ENTRY_SORTS.find((option) => option === event.target.value);
                  if (next) setSort(next);
                }}
              />
              <JournalSwitch
                label="Invariants"
                checked={showInvariants}
                onChange={setShowInvariants}
              />
              <ViewToggle
                label="Entry layout"
                options={LAYOUTS}
                value={layout}
                onChange={setLayout}
              />
            </>
          }
        />
        {noMatches ? (
          <EmptyState
            icon={<SearchX />}
            title="No matching entries"
            hint={`Nothing matches “${needle}”. Try a shorter search.`}
            action={
              <Button size="sm" onClick={clearSearch}>
                Clear search
              </Button>
            }
          />
        ) : layout === 'list' ? (
          <ul className="flex flex-col">{items}</ul>
        ) : (
          <CardGrid as="ul" min="18rem">
            {items}
          </CardGrid>
        )}
      </div>
    );
  };

  return (
    <SectionCard
      headingRef={headingRef}
      title="Entries"
      subtitle="Saved takeaways and the invariants behind them."
      className="min-w-0 lg:col-start-1 lg:row-start-1"
      actions={
        status === 'ready' ? (
          <Badge className="tabular-nums">
            {shown.length === entries.length
              ? formatNumber(entries.length)
              : `${formatNumber(shown.length)} of ${formatNumber(entries.length)}`}
          </Badge>
        ) : null
      }
    >
      {body()}
    </SectionCard>
  );
}
