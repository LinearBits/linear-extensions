import { useState } from 'react';
import type {
  CourseStudyComparisonMatrix,
  CourseStudyIdiomTranslator,
  CourseStudyRealWorldScenario,
  CourseStudyReferenceDeck,
} from '@linearbits/sdk';
import { Badge, Callout, cn, Select } from '@linearbits/sdk/ui';
import { CardGrid, Columns, ITEM_GAP, useHeadingLevel } from './layout';
import { CodeBlock, ItemLinks, StudyText } from './studyUi';

export function ComparisonTool({ matrix }: { readonly matrix: CourseStudyComparisonMatrix }) {
  return (
    <div className={cn('flex flex-col', ITEM_GAP)}>
      <p className="text-xs text-ink3">{matrix.summary}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-start text-xs">
          <caption className="sr-only">{matrix.title}</caption>
          <thead>
            <tr className="text-ink3">
              <th scope="col" className="py-1.5 pe-3 font-semibold">
                Option
              </th>
              {matrix.columns.map((column) => (
                <th key={column} scope="col" className="py-1.5 pe-3 font-semibold">
                  {column}
                </th>
              ))}
              <th scope="col" className="py-1.5 font-semibold">
                Takeaway
              </th>
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row) => (
              <tr key={row.name} className="border-t border-edge/60 align-top">
                <th scope="row" className="py-2 pe-3 font-semibold text-ink">
                  <div className="flex flex-col items-start gap-1">
                    {row.name}
                    <span className="flex flex-wrap gap-1">
                      <Badge>{row.category}</Badge>
                      {row.badges?.map((badge) => (
                        <Badge key={badge} tone="accent">
                          {badge}
                        </Badge>
                      ))}
                    </span>
                    <ItemLinks ids={row.itemId ? [row.itemId] : []} />
                  </div>
                </th>
                {row.values.map((value, index) => (
                  <td key={index} className="py-2 pe-3 text-ink2">
                    <StudyText text={value} />
                  </td>
                ))}
                <td className="py-2 text-ink2">
                  <StudyText text={row.takeaway} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function IdiomsTool({ translator }: { readonly translator: CourseStudyIdiomTranslator }) {
  const [pairId, setPairId] = useState(translator.pairs[0]?.id ?? '');
  const pair = translator.pairs.find((candidate) => candidate.id === pairId) ?? translator.pairs[0];

  return (
    <div className={cn('flex flex-col', ITEM_GAP)}>
      <p className="text-xs text-ink3">{translator.summary}</p>
      {translator.pairs.length > 1 ? (
        <Select
          label="Idiom"
          value={pair?.id ?? ''}
          options={translator.pairs.map((candidate) => ({
            value: candidate.id,
            label: `${candidate.category} · ${candidate.title}`,
          }))}
          onChange={(event) => setPairId(event.target.value)}
        />
      ) : null}
      {pair ? (
        <>
          <Columns from="2xl">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-xs font-semibold text-bad">{translator.beforeLabel}</p>
              <CodeBlock code={pair.beforeCode} label={translator.beforeLabel} />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-xs font-semibold text-good">{translator.afterLabel}</p>
              <CodeBlock code={pair.afterCode} label={translator.afterLabel} />
            </div>
          </Columns>
          <p className="text-xs leading-relaxed text-ink2">
            <StudyText text={pair.whyItMatters} />
          </p>
          {pair.metric ? <Badge tone="accent">{pair.metric}</Badge> : null}
          <ItemLinks ids={pair.itemId ? [pair.itemId] : []} />
        </>
      ) : null}
    </div>
  );
}

export function ReferenceDeckView({
  deck,
  nested = false,
}: {
  readonly deck: CourseStudyReferenceDeck;
  /** Under a deck heading: the card titles go one level down. */
  readonly nested?: boolean;
}) {
  const CardHeading = `h${useHeadingLevel(nested ? 5 : 4)}` as const;
  return (
    <div className={cn('flex flex-col', ITEM_GAP)}>
      <p className="text-xs text-ink3">{deck.summary}</p>
      <CardGrid min="20rem">
        {deck.cards.map((card) => (
          <article
            key={card.id}
            className="flex break-inside-avoid flex-col gap-2 rounded-xl border border-edge/70 p-3"
          >
            <header className="flex flex-wrap items-center justify-between gap-2">
              <CardHeading className="text-sm font-semibold text-ink">{card.title}</CardHeading>
              <span className="flex flex-wrap gap-1">
                <Badge>{card.category}</Badge>
                {card.complexity ? <Badge tone="accent">{card.complexity}</Badge> : null}
              </span>
            </header>
            {card.signature ? (
              <code dir="ltr" className="block overflow-x-auto font-mono text-xs text-ink2">
                {card.signature}
              </code>
            ) : null}
            {card.snippet ? <CodeBlock code={card.snippet} label={card.title} /> : null}
            {card.rules.length ? (
              <ul className="list-disc ps-4 text-xs leading-relaxed text-ink2">
                {card.rules.map((rule, index) => (
                  <li key={index}>
                    <StudyText text={rule} />
                  </li>
                ))}
              </ul>
            ) : null}
            {card.gotcha ? (
              <Callout tone="warn" title="Gotcha">
                <StudyText text={card.gotcha} />
              </Callout>
            ) : null}
            <ItemLinks ids={card.itemId ? [card.itemId] : []} />
          </article>
        ))}
      </CardGrid>
    </div>
  );
}

export function ScenariosTool({
  scenarios,
}: {
  readonly scenarios: readonly CourseStudyRealWorldScenario[];
}) {
  const Heading = `h${useHeadingLevel(4)}` as const;
  return (
    <CardGrid min="20rem">
      {scenarios.map((scenario) => (
        <article
          key={scenario.id}
          className="flex flex-col gap-2 rounded-xl border border-edge/70 p-3 text-xs text-ink2"
        >
          <header className="flex flex-wrap items-center justify-between gap-2">
            <Heading className="text-sm font-semibold text-ink">{scenario.title}</Heading>
            <span className="flex flex-wrap gap-1">
              <Badge>{scenario.system}</Badge>
              <Badge>{scenario.domain}</Badge>
            </span>
          </header>
          <dl className="grid gap-1.5">
            <div>
              <dt className="font-semibold text-ink">Problem</dt>
              <dd>
                <StudyText text={scenario.problem} />
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">Course concept</dt>
              <dd>
                <StudyText text={scenario.courseConcept} />
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">Architecture move</dt>
              <dd>
                <StudyText text={scenario.architectureMove} />
              </dd>
            </div>
          </dl>
          {scenario.metrics.length ? (
            <span className="flex flex-wrap gap-1">
              {scenario.metrics.map((metric) => (
                <Badge key={metric} tone="accent">
                  {metric}
                </Badge>
              ))}
            </span>
          ) : null}
          <ItemLinks ids={scenario.itemIds ?? []} />
        </article>
      ))}
    </CardGrid>
  );
}
