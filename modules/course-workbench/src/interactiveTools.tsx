import { useEffect, useRef, useState } from 'react';
import type {
  CourseStudyDecisionOption,
  CourseStudyDecisionTree,
  CourseStudyMemoryInspector,
  CourseStudyRefactorClinic,
} from '@linearbits/sdk';
import { Badge, Button, Callout, cn, Select } from '@linearbits/sdk/ui';
import { formatNumber } from './format';
import { Columns, ITEM_GAP } from './layout';
import { CodeBlock, ItemLinks, StudyText } from './studyUi';

type DecisionResult = NonNullable<CourseStudyDecisionOption['result']>;

export function DecisionTreeTool({ tree }: { readonly tree: CourseStudyDecisionTree }) {
  const [path, setPath] = useState<readonly string[]>([tree.rootId]);
  const [result, setResult] = useState<DecisionResult | null>(null);
  const node = tree.nodes[path[path.length - 1] ?? tree.rootId];
  const rootRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const focusStep = useRef(false);

  // A step replaces the buttons, so the focused one may be gone: focus the new step instead.
  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    stepRef.current?.focus();
  }, [path, result]);

  const step = (move: () => void) => {
    focusStep.current = rootRef.current?.contains(document.activeElement) ?? false;
    move();
  };
  const choose = (option: CourseStudyDecisionOption) =>
    step(() => {
      if (option.result) setResult(option.result);
      else if (option.nextId) setPath([...path, option.nextId]);
    });
  const back = () =>
    step(() => {
      if (result) setResult(null);
      else setPath(path.slice(0, -1));
    });

  return (
    <div ref={rootRef} className={cn('flex flex-col', ITEM_GAP)}>
      <p className="text-xs text-ink3">{tree.summary}</p>
      <div ref={stepRef} tabIndex={-1} className="flex flex-col rounded-lg outline-none">
        {result ? (
          <Callout tone="good" title={result.title}>
            <div className="flex flex-col gap-2">
              <StudyText text={result.recommendation} />
              {result.complexity ? <Badge tone="accent">{result.complexity}</Badge> : null}
              {result.snippet ? <CodeBlock code={result.snippet} /> : null}
              <ItemLinks ids={result.itemIds ?? []} />
            </div>
          </Callout>
        ) : node ? (
          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">
              Question {formatNumber(path.length)}
            </p>
            <p className="text-sm font-semibold text-ink">
              <StudyText text={node.prompt} />
            </p>
            {node.context ? (
              <p className="text-xs text-ink3">
                <StudyText text={node.context} />
              </p>
            ) : null}
            <div className="flex flex-col gap-1.5">
              {node.options.map((option, index) => (
                <Button
                  key={index}
                  variant="ghost"
                  className="justify-start text-start"
                  onClick={() => choose(option)}
                >
                  <StudyText text={option.label} />
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <Callout tone="warn">
            This decision tree has no node named “{path[path.length - 1]}”.
          </Callout>
        )}
      </div>
      {path.length > 1 || result ? (
        <div className="flex gap-2">
          <Button size="xs" variant="quiet" onClick={back}>
            Back
          </Button>
          <Button
            size="xs"
            variant="quiet"
            onClick={() =>
              step(() => {
                setPath([tree.rootId]);
                setResult(null);
              })
            }
          >
            Start over
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function MemoryTool({ inspector }: { readonly inspector: CourseStudyMemoryInspector }) {
  const [scenarioId, setScenarioId] = useState(inspector.scenarios[0]?.id ?? '');
  const [stepIndex, setStepIndex] = useState(0);
  const scenario =
    inspector.scenarios.find((candidate) => candidate.id === scenarioId) ?? inspector.scenarios[0];
  const step = scenario?.steps[stepIndex];
  const stepCount = scenario?.steps.length ?? 0;
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  /** The other step button, once the one pressed is disabled at the first or last step. */
  const focusAfter = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    focusAfter.current?.focus();
    focusAfter.current = null;
  }, [stepIndex]);

  const goTo = (index: number) => {
    if (index === 0) focusAfter.current = nextRef.current;
    else if (index >= stepCount - 1) focusAfter.current = previousRef.current;
    setStepIndex(index);
  };

  return (
    <div className={cn('flex flex-col', ITEM_GAP)}>
      <p className="text-xs text-ink3">{inspector.summary}</p>
      {inspector.scenarios.length > 1 ? (
        <Select
          label="Scenario"
          value={scenario?.id ?? ''}
          options={inspector.scenarios.map((candidate) => ({
            value: candidate.id,
            label: candidate.title,
          }))}
          onChange={(event) => {
            setScenarioId(event.target.value);
            setStepIndex(0);
          }}
        />
      ) : null}
      {scenario ? <CodeBlock code={scenario.code} label={scenario.title} /> : null}
      {step ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">
              Step {formatNumber(stepIndex + 1)} of {formatNumber(stepCount)}: {step.label}
            </p>
            <div className="flex gap-1.5">
              <Button
                ref={previousRef}
                size="xs"
                disabled={stepIndex === 0}
                onClick={() => goTo(stepIndex - 1)}
              >
                Previous step
              </Button>
              <Button
                ref={nextRef}
                size="xs"
                disabled={stepIndex >= stepCount - 1}
                onClick={() => goTo(stepIndex + 1)}
              >
                Next step
              </Button>
            </div>
          </div>
          <p className="text-xs text-ink2">
            <StudyText text={step.explanation} />
          </p>
          <Columns from="md">
            <section aria-label="Stack" className="rounded-lg border border-edge/70 p-2">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink3">
                Stack
              </p>
              <ul dir="ltr" className="flex flex-col gap-1 font-mono text-xs text-ink2">
                {step.stack.map((frame, index) => (
                  <li key={index}>
                    {frame.name} = {frame.value}
                    {frame.targetId ? <span className="text-ink3"> → {frame.targetId}</span> : null}
                  </li>
                ))}
              </ul>
            </section>
            <section
              aria-label="Heap"
              className="flex flex-col gap-1.5 rounded-lg border border-edge/70 p-2"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Heap</p>
              {step.heap.map((object) => (
                <div key={object.id} className="rounded-md bg-panel2 p-1.5">
                  <p
                    dir="ltr"
                    className="flex flex-wrap items-center gap-1 font-mono text-xs text-ink"
                  >
                    {object.id}
                    <Badge>{object.kind}</Badge>
                    {object.header ? <span className="text-ink3">{object.header}</span> : null}
                  </p>
                  <ul dir="ltr" className="font-mono text-xs text-ink2">
                    {object.fields.map((field, index) => (
                      <li
                        key={index}
                        className={
                          field.highlight ? 'font-semibold text-[var(--accent)]' : undefined
                        }
                      >
                        {field.label}: {field.value}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          </Columns>
          {step.output ? <CodeBlock code={step.output} label="Output" /> : null}
        </div>
      ) : null}
    </div>
  );
}

export function ClinicTool({ clinic }: { readonly clinic: CourseStudyRefactorClinic }) {
  const [drillId, setDrillId] = useState(clinic.drills[0]?.id ?? '');
  const [picked, setPicked] = useState<number | null>(null);
  const drill = clinic.drills.find((candidate) => candidate.id === drillId) ?? clinic.drills[0];
  if (!drill) return <p className="text-xs text-ink3">{clinic.summary}</p>;
  const choice = picked === null ? undefined : drill.choices[picked];

  return (
    <div className={cn('flex flex-col', ITEM_GAP)}>
      <p className="text-xs text-ink3">{clinic.summary}</p>
      {clinic.drills.length > 1 ? (
        <Select
          label="Drill"
          value={drill.id}
          options={clinic.drills.map((candidate) => ({
            value: candidate.id,
            label: `${candidate.category} · ${candidate.title}`,
          }))}
          onChange={(event) => {
            setDrillId(event.target.value);
            setPicked(null);
          }}
        />
      ) : null}
      <p className="text-xs text-ink2">
        <span className="font-semibold text-ink">Symptom: </span>
        <StudyText text={drill.symptom} />
      </p>
      <CodeBlock code={drill.buggyCode} label="Buggy code" />
      <p className="text-sm font-medium text-ink">
        <StudyText text={drill.prompt} />
      </p>
      <div className="flex flex-col gap-1.5">
        {drill.choices.map((option, index) => (
          <Button
            key={index}
            variant={picked === index ? (option.correct ? 'good' : 'danger') : 'ghost'}
            className="justify-start text-start"
            aria-pressed={picked === index}
            onClick={() => setPicked(index)}
          >
            <StudyText text={option.label} />
          </Button>
        ))}
      </div>
      {choice ? (
        <Callout
          tone={choice.correct ? 'good' : 'bad'}
          title={choice.correct ? 'Correct' : 'Not quite'}
        >
          <div className="flex flex-col gap-2">
            <StudyText text={choice.feedback} />
            {choice.correct && choice.fixedCode ? (
              <CodeBlock code={choice.fixedCode} label="Fixed code" />
            ) : null}
          </div>
        </Callout>
      ) : null}
    </div>
  );
}
