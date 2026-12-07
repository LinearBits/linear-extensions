import {
  useCallback,
  useDeferredValue,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BookOpen, LayoutGrid, Library, List, SearchX } from 'lucide-react';
import {
  usePlatformHost,
  type CourseStudyEncyclopediaEntry,
  type CourseStudyGlossaryTerm,
} from '@linearbits/sdk';
import { Badge, Button, Card, cn, EmptyState, useModuleScreen } from '@linearbits/sdk/ui';
import { PrefSwitch, SearchField, ViewToggle, type ViewOption } from './controls';
import { countOf, formatNumber } from './format';
import { filterTerms, groupByTopic, indexEntries, normalizeName } from './glossaryTerms';
import {
  CardGrid,
  ITEM_GAP,
  PANEL_PAD,
  SECTION_GAP,
  Toolbar,
  useHeadingLevel,
  usePref,
} from './layout';
import { NotReady, StudyText } from './studyUi';
import { useLoad } from './useLoad';

const GROUP_BY_TOPIC_KEY = 'pref.glossary-by-topic';
const LAYOUT_KEY = 'pref.glossary-layout';

type TermLayout = 'cards' | 'list';

const LAYOUTS: readonly ViewOption<TermLayout>[] = [
  { id: 'cards', label: 'Cards', icon: LayoutGrid },
  { id: 'list', label: 'List', icon: List },
];

const LAYOUT_IDS = LAYOUTS.map((option) => option.id);

const EMPTY_INDEX: ReadonlyMap<string, CourseStudyEncyclopediaEntry> = new Map();

function TermItem({
  term,
  entry,
  grouped,
  layout,
}: {
  readonly term: CourseStudyGlossaryTerm;
  readonly entry: CourseStudyEncyclopediaEntry | undefined;
  /** Under a topic heading: no topic badge, one heading level down. */
  readonly grouped: boolean;
  readonly layout: TermLayout;
}) {
  const host = usePlatformHost();
  const Heading = `h${useHeadingLevel(grouped ? 5 : 4)}` as const;
  const title = (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <Heading className="text-sm font-semibold text-ink">{term.term}</Heading>
      {grouped ? null : <Badge>{term.topicTitle}</Badge>}
    </div>
  );
  const details = (
    <>
      <p className="text-xs leading-relaxed text-ink2">
        <StudyText text={term.summary} />
      </p>
      {term.examples.length ? (
        <div className="flex flex-wrap gap-1">
          {term.examples.map((example, index) => (
            <code
              key={index}
              dir="ltr"
              className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-[11px] text-ink2"
            >
              {example}
            </code>
          ))}
        </div>
      ) : null}
      <div className={cn('flex flex-wrap gap-1.5', layout === 'cards' && 'mt-auto')}>
        <Button
          size="xs"
          variant="quiet"
          onClick={() => host.navigate(host.courseStudy.itemPath(term.lessonId))}
        >
          <BookOpen className="size-3.5" aria-hidden />
          Lesson: {term.lessonTitle}
        </Button>
        {entry ? (
          <Button size="xs" variant="ghost" onClick={() => host.navigate(entry.path)}>
            <Library className="size-3.5" aria-hidden />
            Tech Encyclopedia: {entry.name}
          </Button>
        ) : null}
      </div>
    </>
  );

  if (layout === 'list') {
    return (
      <li className="grid break-inside-avoid gap-x-4 gap-y-1.5 border-b border-edge/60 py-2.5 last:border-b-0 @2xl:grid-cols-[minmax(10rem,16rem)_minmax(0,1fr)]">
        {title}
        <div className="flex min-w-0 flex-col gap-1.5">{details}</div>
      </li>
    );
  }
  return (
    <li className="flex h-full break-inside-avoid flex-col gap-2 rounded-xl border border-edge/70 p-3">
      {title}
      {details}
    </li>
  );
}

export function GlossaryView({ kitId }: { readonly kitId: string }) {
  const { courseStudy } = usePlatformHost();
  const onModulePage = useModuleScreen() !== null;
  const loadGlossary = useCallback(() => courseStudy.load(kitId, 'glossary'), [courseStudy, kitId]);
  const loadEntries = useCallback(() => courseStudy.loadEncyclopediaEntries(), [courseStudy]);
  const [glossary, retry] = useLoad(loadGlossary);
  const [entries] = useLoad(loadEntries);
  const [query, setQuery] = useState('');
  const searchedFor = useDeferredValue(query);
  const searchRef = useRef<HTMLInputElement>(null);
  const [byTopic, setByTopic] = usePref(GROUP_BY_TOPIC_KEY, false);
  const [layout, setLayout] = usePref<TermLayout>(LAYOUT_KEY, 'cards', LAYOUT_IDS);
  const headingId = useId();
  const cardLevel = useHeadingLevel(3);
  const TopicHeading = `h${useHeadingLevel(4)}` as const;
  const entryByName = useMemo(
    () => (entries.status === 'ready' ? indexEntries(entries.data) : EMPTY_INDEX),
    [entries],
  );
  const terms = useMemo(
    () => (glossary.status === 'ready' ? filterTerms(glossary.data, searchedFor) : []),
    [glossary, searchedFor],
  );
  const topics = useMemo(() => (byTopic ? groupByTopic(terms) : null), [byTopic, terms]);

  const header = {
    className: PANEL_PAD,
    title: 'Glossary',
    headingLevel: cardLevel,
    subtitle:
      'Course terms with their lessons. A term that names a Tech Encyclopedia entry links to it.',
  };

  if (glossary.status !== 'ready') {
    return (
      <Card {...header}>
        <NotReady loaded={glossary} what="glossary" onRetry={retry} />
      </Card>
    );
  }

  const total = glossary.data.length;
  if (total === 0) {
    return (
      <Card {...header}>
        <EmptyState
          icon={<Library />}
          title="This course has no glossary yet"
          hint="Terms appear here once the course pack exports ./glossary."
        />
      </Card>
    );
  }

  const termList = (list: readonly CourseStudyGlossaryTerm[], grouped: boolean): ReactNode => {
    const items = list.map((term) => (
      <TermItem
        key={term.id}
        term={term}
        entry={entryByName.get(normalizeName(term.term))}
        grouped={grouped}
        layout={layout}
      />
    ));
    return layout === 'list' ? (
      <ul className="flex flex-col">{items}</ul>
    ) : (
      <CardGrid as="ul" min="20rem">
        {items}
      </CardGrid>
    );
  };

  return (
    <Card {...header}>
      <div className={cn('flex flex-col', ITEM_GAP)}>
        <Toolbar
          label="Glossary filters"
          sticky
          start={
            <SearchField
              inputRef={searchRef}
              value={query}
              onChange={setQuery}
              label="Search the glossary"
              placeholder="Search terms, examples and lessons"
              slashFocus={onModulePage}
              className="w-full @md:max-w-md"
            />
          }
          end={
            <>
              <p className="text-xs tabular-nums text-ink3" aria-live="polite">
                {`${formatNumber(terms.length)} of ${countOf(total, 'term')}`}
              </p>
              <div data-print="hide" className="contents">
                <PrefSwitch label="Group by topic" checked={byTopic} onChange={setByTopic} />
                <ViewToggle
                  label="Glossary layout"
                  options={LAYOUTS}
                  value={layout}
                  onChange={setLayout}
                />
              </div>
            </>
          }
        />
        {!terms.length ? (
          <EmptyState
            icon={<SearchX />}
            title="No matching terms"
            hint={`Nothing matches “${searchedFor.trim()}”. Try a shorter search.`}
            action={
              <Button
                size="sm"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                Clear search
              </Button>
            }
          />
        ) : topics ? (
          <div className={cn('flex flex-col', SECTION_GAP)}>
            {topics.map((topic) => (
              <section
                key={topic.topicId}
                aria-labelledby={`${headingId}-${topic.topicId}`}
                className="flex flex-col gap-2"
              >
                <div className="flex items-baseline gap-2">
                  <TopicHeading
                    id={`${headingId}-${topic.topicId}`}
                    className="text-xs font-semibold uppercase tracking-wider text-ink3"
                  >
                    {topic.topicTitle}
                  </TopicHeading>
                  <span className="text-xs tabular-nums text-ink3">
                    {countOf(topic.terms.length, 'term')}
                  </span>
                </div>
                {termList(topic.terms, true)}
              </section>
            ))}
          </div>
        ) : (
          termList(terms, false)
        )}
      </div>
    </Card>
  );
}
