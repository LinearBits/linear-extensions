import { useCallback, useId, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { usePlatformHost, type CourseStudyCheatsheetSection } from '@linearbits/sdk';
import { Card, cn, EmptyState, Select } from '@linearbits/sdk/ui';
import { countOf } from './format';
import { CardGrid, ITEM_GAP, PANEL_PAD, SECTION_GAP, Toolbar, useHeadingLevel } from './layout';
import { ReferenceDeckView } from './referenceTools';
import { NotReady, StudyText } from './studyUi';
import { useLoad } from './useLoad';

const ALL = 'all';

const SUBTITLE = 'Definitions and rules for every topic, plus reference cards.';

function SectionView({ section }: { readonly section: CourseStudyCheatsheetSection }) {
  const headingId = useId();
  const Heading = `h${useHeadingLevel(4)}` as const;
  return (
    <section
      aria-labelledby={headingId}
      className="flex h-full break-inside-avoid flex-col gap-2 rounded-xl border border-edge/70 p-3"
    >
      <Heading id={headingId} className="text-sm font-semibold text-ink">
        {section.topicTitle}
      </Heading>
      {section.summary ? <p className="text-xs text-ink3">{section.summary}</p> : null}
      {section.definitions.length ? (
        <dl className="flex flex-col gap-1.5 text-xs">
          {section.definitions.map((definition) => (
            <div key={definition.id}>
              <dt className="font-semibold text-ink">{definition.term}</dt>
              <dd className="text-ink2">
                <StudyText text={definition.summary} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {section.rules.length ? (
        <ul className="list-disc ps-4 text-xs leading-relaxed text-ink2">
          {section.rules.map((rule, index) => (
            <li key={index}>
              <StudyText text={rule.text} />
              {rule.lessonTitle ? <span className="text-ink3"> · {rule.lessonTitle}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function CheatsheetView({ kitId }: { readonly kitId: string }) {
  const { courseStudy } = usePlatformHost();
  const load = useCallback(() => courseStudy.load(kitId, 'cheatsheet'), [courseStudy, kitId]);
  const [cheatsheet, retry] = useLoad(load);
  const [shown, setShown] = useState(ALL);
  const deckHeadingId = useId();
  const headingLevel = useHeadingLevel(3);
  const DeckHeading = `h${useHeadingLevel(4)}` as const;

  if (cheatsheet.status !== 'ready') {
    return (
      <Card
        className={PANEL_PAD}
        title="Cheatsheet"
        subtitle={SUBTITLE}
        headingLevel={headingLevel}
      >
        <NotReady loaded={cheatsheet} what="cheatsheet" onRetry={retry} />
      </Card>
    );
  }
  const { courseTitle, sections, referenceDecks } = cheatsheet.data;
  const visibleSections =
    shown === ALL ? sections : sections.filter((section) => `topic:${section.topicId}` === shown);
  const visibleDecks =
    shown === ALL ? referenceDecks : referenceDecks.filter((deck) => `deck:${deck.id}` === shown);

  if (!sections.length && !referenceDecks.length) {
    return (
      <Card
        className={PANEL_PAD}
        title={`${courseTitle} cheatsheet`}
        subtitle={SUBTITLE}
        headingLevel={headingLevel}
      >
        <EmptyState
          icon={<ScrollText />}
          title="This cheatsheet is empty"
          hint="Topics and reference cards appear here once the course pack exports them."
        />
      </Card>
    );
  }

  return (
    <Card
      className={PANEL_PAD}
      title={`${courseTitle} cheatsheet`}
      subtitle={SUBTITLE}
      headingLevel={headingLevel}
    >
      <div className={cn('flex flex-col', SECTION_GAP)}>
        <Toolbar
          label="Cheatsheet filter"
          sticky
          start={
            <div className="w-full @md:max-w-xs">
              <Select
                label="Show"
                value={shown}
                options={[
                  { value: ALL, label: 'Everything' },
                  ...sections.map((section) => ({
                    value: `topic:${section.topicId}`,
                    label: section.topicTitle,
                  })),
                  ...referenceDecks.map((deck) => ({
                    value: `deck:${deck.id}`,
                    label: deck.title,
                  })),
                ]}
                onChange={(event) => setShown(event.target.value)}
              />
            </div>
          }
          end={
            <p className="text-xs tabular-nums text-ink3">
              {[
                countOf(sections.length, 'topic'),
                countOf(referenceDecks.length, 'reference deck'),
              ].join(' · ')}
            </p>
          }
        />
        {visibleSections.length ? (
          <CardGrid min="22rem">
            {visibleSections.map((section) => (
              <SectionView key={section.topicId} section={section} />
            ))}
          </CardGrid>
        ) : null}
        {visibleDecks.map((deck) => (
          <section
            key={deck.id}
            aria-labelledby={`${deckHeadingId}-${deck.id}`}
            className={cn('flex flex-col', ITEM_GAP)}
          >
            <DeckHeading
              id={`${deckHeadingId}-${deck.id}`}
              className="text-sm font-semibold text-ink"
            >
              {deck.title}
            </DeckHeading>
            <ReferenceDeckView deck={deck} nested />
          </section>
        ))}
      </div>
    </Card>
  );
}
