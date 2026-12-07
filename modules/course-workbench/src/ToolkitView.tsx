import { useCallback, useId, useMemo, useState, type ReactElement } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { usePlatformHost, type CourseStudyToolkit } from '@linearbits/sdk';
import { Badge, Button, Card, cn, focusRing, Select } from '@linearbits/sdk/ui';
import { CalculatorTool } from './CalculatorTool';
import { countOf } from './format';
import { ClinicTool, DecisionTreeTool, MemoryTool } from './interactiveTools';
import { ITEM_GAP, PANEL_PAD, SECTION_GAP, useHeadingLevel, usePref } from './layout';
import { ComparisonTool, IdiomsTool, ReferenceDeckView, ScenariosTool } from './referenceTools';
import { NotReady, StudyBoundary } from './studyUi';
import { useLoad } from './useLoad';

type ToolKind =
  | 'decision'
  | 'calculator'
  | 'comparison'
  | 'idioms'
  | 'memory'
  | 'clinic'
  | 'reference'
  | 'scenarios';

/** How each kind of tool reads in the picker (`prefix · title`) and as a tool-list heading. */
const KINDS: Readonly<Record<ToolKind, { readonly prefix: string; readonly heading: string }>> = {
  decision: { prefix: 'Decision tree', heading: 'Decision tree' },
  calculator: { prefix: 'Calculator', heading: 'Calculators' },
  comparison: { prefix: 'Comparison', heading: 'Comparisons' },
  idioms: { prefix: 'Idioms', heading: 'Idioms' },
  memory: { prefix: 'Memory inspector', heading: 'Memory inspectors' },
  clinic: { prefix: 'Refactor clinic', heading: 'Refactor clinics' },
  reference: { prefix: 'Reference', heading: 'Reference' },
  scenarios: { prefix: 'Real-world', heading: 'Real-world' },
};

const TOOL_RAIL_KEY = 'pref.tool-rail';

interface ToolEntry {
  readonly key: string;
  readonly kind: ToolKind;
  readonly title: string;
  readonly label: string;
  readonly element: ReactElement;
}

const tool = (kind: ToolKind, id: string, title: string, element: ReactElement): ToolEntry => ({
  key: `${kind}:${id}`,
  kind,
  title,
  label: `${KINDS[kind].prefix} · ${title}`,
  element,
});

/** Every tool a toolkit declares, in schema order. */
function listTools(toolkit: CourseStudyToolkit): readonly ToolEntry[] {
  const tree = toolkit.decisionTree;
  return [
    tool('decision', tree.id, tree.title, <DecisionTreeTool tree={tree} />),
    ...toolkit.calculators.map((spec) =>
      tool('calculator', spec.id, spec.title, <CalculatorTool spec={spec} />),
    ),
    ...toolkit.comparisonMatrices.map((matrix) =>
      tool('comparison', matrix.id, matrix.title, <ComparisonTool matrix={matrix} />),
    ),
    ...toolkit.idiomTranslators.map((translator) =>
      tool('idioms', translator.id, translator.title, <IdiomsTool translator={translator} />),
    ),
    ...toolkit.memoryInspectors.map((inspector) =>
      tool('memory', inspector.id, inspector.title, <MemoryTool inspector={inspector} />),
    ),
    ...toolkit.refactorClinics.map((clinic) =>
      tool('clinic', clinic.id, clinic.title, <ClinicTool clinic={clinic} />),
    ),
    ...toolkit.referenceDecks.map((deck) =>
      tool('reference', deck.id, deck.title, <ReferenceDeckView deck={deck} />),
    ),
    ...(toolkit.realWorldScenarios.length
      ? [
          {
            key: 'scenarios',
            kind: 'scenarios',
            title: 'Real-world systems',
            label: 'Real-world systems',
            element: <ScenariosTool scenarios={toolkit.realWorldScenarios} />,
          } satisfies ToolEntry,
        ]
      : []),
  ];
}

/** Tools grouped by kind; `listTools` keeps each kind contiguous. */
function groupTools(
  tools: readonly ToolEntry[],
): readonly { readonly kind: ToolKind; readonly tools: readonly ToolEntry[] }[] {
  const groups: { kind: ToolKind; tools: ToolEntry[] }[] = [];
  for (const entry of tools) {
    const last = groups.at(-1);
    if (last?.kind === entry.kind) last.tools.push(entry);
    else groups.push({ kind: entry.kind, tools: [entry] });
  }
  return groups;
}

/** The side list of tools on wide screens; narrow panels use the Tool picker instead. */
function ToolRail({
  tools,
  value,
  onChange,
}: {
  readonly tools: readonly ToolEntry[];
  readonly value: string | undefined;
  readonly onChange: (key: string) => void;
}) {
  const groups = useMemo(() => groupTools(tools), [tools]);
  const headingId = useId();
  return (
    <nav
      aria-label="Toolkit tools"
      className={cn('hidden flex-col self-start @3xl:sticky @3xl:top-0 @3xl:flex', ITEM_GAP)}
    >
      {groups.map((group) => (
        <div key={group.kind} className="flex flex-col gap-0.5">
          <p
            id={`${headingId}-${group.kind}`}
            className="px-2 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink3"
          >
            {KINDS[group.kind].heading}
          </p>
          <ul aria-labelledby={`${headingId}-${group.kind}`} className="flex flex-col gap-0.5">
            {group.tools.map((entry) => {
              const active = entry.key === value;
              return (
                <li key={entry.key}>
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onChange(entry.key)}
                    className={cn(
                      focusRing,
                      'min-h-8 w-full rounded-lg px-2 py-1.5 text-start text-xs transition-colors motion-reduce:transition-none',
                      active
                        ? 'bg-[var(--accent)]/12 font-medium text-ink'
                        : 'text-ink2 hover:bg-panel2 hover:text-ink',
                    )}
                  >
                    {entry.title}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ToolkitTools({ toolkit }: { readonly toolkit: CourseStudyToolkit }) {
  const tools = useMemo(() => listTools(toolkit), [toolkit]);
  const [toolKey, setToolKey] = useState(tools[0]?.key ?? '');
  const [railOpen, setRailOpen] = usePref(TOOL_RAIL_KEY, true);
  const current = tools.find((entry) => entry.key === toolKey) ?? tools[0];
  const headingLevel = useHeadingLevel(3);

  return (
    <Card
      className={PANEL_PAD}
      title={toolkit.title}
      subtitle={toolkit.subtitle}
      headingLevel={headingLevel}
      actions={
        <>
          <Badge className="tabular-nums">{countOf(tools.length, 'tool')}</Badge>
          <Button
            size="icon"
            variant="quiet"
            className="hidden size-8 @3xl:inline-flex"
            aria-label="Tool list"
            aria-pressed={railOpen}
            title={railOpen ? 'Hide the tool list' : 'Show the tool list'}
            onClick={() => setRailOpen(!railOpen)}
          >
            {railOpen ? (
              <PanelLeftClose className="size-4 rtl:-scale-x-100" aria-hidden />
            ) : (
              <PanelLeftOpen className="size-4 rtl:-scale-x-100" aria-hidden />
            )}
          </Button>
        </>
      }
    >
      <div
        className={cn(
          'grid',
          SECTION_GAP,
          railOpen && '@3xl:grid-cols-[minmax(11rem,14rem)_minmax(0,1fr)]',
        )}
      >
        {railOpen ? <ToolRail tools={tools} value={current?.key} onChange={setToolKey} /> : null}
        <div className={cn('flex min-w-0 flex-col', ITEM_GAP)}>
          <div className={cn('@md:max-w-md', railOpen && '@3xl:hidden')}>
            <Select
              label="Tool"
              value={current?.key ?? ''}
              options={tools.map((entry) => ({ value: entry.key, label: entry.label }))}
              onChange={(event) => setToolKey(event.target.value)}
            />
          </div>
          {current ? (
            <section key={current.key} aria-label={current.label}>
              <StudyBoundary what={`the “${current.title}” tool`} resetKey={current.key}>
                {current.element}
              </StudyBoundary>
            </section>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export function ToolkitView({ kitId }: { readonly kitId: string }) {
  const { courseStudy } = usePlatformHost();
  const load = useCallback(() => courseStudy.load(kitId, 'toolkit'), [courseStudy, kitId]);
  const [toolkit, retry] = useLoad(load);
  const headingLevel = useHeadingLevel(3);
  return toolkit.status === 'ready' ? (
    <ToolkitTools toolkit={toolkit.data} />
  ) : (
    <Card className={PANEL_PAD} title="Toolkit" headingLevel={headingLevel}>
      <NotReady loaded={toolkit} what="toolkit" onRetry={retry} />
    </Card>
  );
}
