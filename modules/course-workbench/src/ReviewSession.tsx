import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, cn, EmptyState, Meter } from '@linearbits/sdk/ui';
import { usePageKeys } from './controls';
import { countOf, formatNumber } from './format';
import { ITEM_GAP, PANEL_PAD } from './layout';
import {
  BOX_INTERVAL_DAYS,
  buildQueue,
  dayNumber,
  mergeLogs,
  pruneLog,
  readLog,
  sameLog,
  schedule,
  serializeLog,
  type Grade,
  type ReviewLog,
} from './spacedRepetition';
import { StudyText } from './studyUi';

export interface StudyCard {
  readonly id: string;
  readonly front: string;
  readonly back: string;
  readonly hint?: string | undefined;
  readonly tags: readonly string[];
  readonly link?: { readonly path: string; readonly label: string } | undefined;
}

const days = (count: number) => countOf(count, 'day');

const KBD =
  'rounded border border-b-2 border-edge bg-panel2 px-1 font-mono text-[0.7rem] text-ink2';

/** The review keys, beside the buttons they press (the buttons carry them as aria-keyshortcuts). */
function KeyHint({ revealed }: { readonly revealed: boolean }) {
  const keys: readonly (readonly [string, string])[] = revealed
    ? [
        ['1', 'Again'],
        ['2', 'Good'],
        ['3', 'Easy'],
      ]
    : [['Space', 'Show answer']];
  return (
    <p aria-hidden className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink3">
      {keys.map(([key, action]) => (
        <span key={key} className="inline-flex items-center gap-1">
          <kbd className={KBD}>{key}</kbd>
          {action}
        </span>
      ))}
    </p>
  );
}

export function ReviewSession({
  storageKey,
  cards,
  showStats,
  keys,
}: {
  readonly storageKey: string;
  readonly cards: readonly StudyCard[];
  readonly showStats: boolean;
  /** Space shows the answer and 1, 2, 3 grade it: on the module page, not in drawers or panels. */
  readonly keys: boolean;
}) {
  const host = usePlatformHost();
  const { state } = host;
  const ids = useMemo(() => cards.map((card) => card.id), [cards]);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const [day] = useState(dayNumber);
  const [log, setLog] = useState<ReviewLog>(() =>
    readLog(state.getLocal<unknown>(storageKey, null)),
  );
  const [queue, setQueue] = useState<readonly string[]>(() => buildQueue(ids, log, day));
  const [reviewed, setReviewed] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [hinted, setHinted] = useState(false);
  const started = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const showRef = useRef<HTMLButtonElement>(null);
  const goodRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  /** Where focus goes once a step has removed the button that had it. */
  const nextFocus = useRef<'show' | 'good' | null>(null);

  useEffect(() => {
    const target = nextFocus.current;
    if (!target) return;
    nextFocus.current = null;
    ((target === 'good' ? goodRef : showRef).current ?? doneRef.current)?.focus();
  });

  const keepFocus = (target: 'show' | 'good') => {
    if (rootRef.current?.contains(document.activeElement)) nextFocus.current = target;
  };

  useEffect(
    () =>
      state.hydrate<unknown>(storageKey, (remote) => {
        const remoteLog = readLog(remote);
        const merged = mergeLogs(readLog(state.getLocal<unknown>(storageKey, null)), remoteLog);
        const stored = serializeLog(merged);
        state.setLocal(storageKey, stored);
        // A grade made before this landed wrote this device's log alone; write
        // back the union so the cloud keeps every device's progress.
        if (!sameLog(merged, remoteLog)) state.scheduleWrite(storageKey, stored);
        setLog(merged);
        if (!started.current) setQueue(buildQueue(ids, merged, day));
      }),
    [state, storageKey, ids, day],
  );

  const current = queue[0] === undefined ? undefined : byId.get(queue[0]);
  const { studied, due, nextDue } = useMemo(
    () => ({
      studied: ids.filter((id) => log[id]).length,
      due: ids.filter((id) => (log[id]?.[1] ?? Infinity) <= day).length,
      nextDue: Math.min(...Object.values(log).map(([, dueDay]) => dueDay)),
    }),
    [ids, log, day],
  );

  const reveal = () => {
    keepFocus('good');
    setRevealed(true);
  };

  const grade = (result: Grade) => {
    if (!current) return;
    keepFocus('show');
    started.current = true;
    const next = pruneLog(
      { ...log, [current.id]: schedule(log[current.id], result, day, Date.now()) },
      new Set(ids),
    );
    setLog(next);
    const stored = serializeLog(next);
    state.setLocal(storageKey, stored);
    state.scheduleWrite(storageKey, stored);
    setQueue(result === 'again' ? [...queue.slice(1), current.id] : queue.slice(1));
    if (result !== 'again') setReviewed(reviewed + 1);
    setRevealed(false);
    setHinted(false);
  };

  usePageKeys(
    {
      ' ': () => (current && !revealed ? reveal() : false),
      '1': () => (current && revealed ? grade('again') : false),
      '2': () => (current && revealed ? grade('good') : false),
      '3': () => (current && revealed ? grade('easy') : false),
    },
    keys,
  );

  const gradeLabel = (result: Grade) => {
    const interval = BOX_INTERVAL_DAYS[schedule(log[current?.id ?? ''], result, day)[0]] ?? 0;
    return interval ? days(interval) : 'today';
  };

  const unseen = ids.length - studied;
  const link = current?.link;

  return (
    <div ref={rootRef} className={cn('mx-auto flex w-full max-w-3xl flex-col', ITEM_GAP)}>
      {showStats ? (
        <>
          <div className="flex flex-wrap gap-1.5 tabular-nums">
            <Badge tone="accent">{`${formatNumber(queue.length)} left in this session`}</Badge>
            <Badge>{`${formatNumber(due)} due`}</Badge>
            <Badge>{`${formatNumber(unseen)} new`}</Badge>
            <Badge tone="good">
              {`${formatNumber(studied)} of ${formatNumber(ids.length)} studied`}
            </Badge>
          </div>
          <Meter
            value={reviewed}
            max={Math.max(1, reviewed + queue.length)}
            label="Session progress"
          />
        </>
      ) : null}
      {current ? (
        <article
          className={cn(
            'flex flex-col rounded-xl border border-edge/70 bg-bg/40',
            ITEM_GAP,
            PANEL_PAD,
          )}
        >
          <div className="flex flex-wrap gap-1">
            {[...new Set(current.tags.filter(Boolean))].map((tag) => (
              <Badge key={tag}>{tag}</Badge>
            ))}
          </div>
          <p className="text-base font-medium text-ink">
            <StudyText text={current.front} />
          </p>
          {hinted && current.hint ? (
            <p className="text-xs text-ink3">
              Hint: <StudyText text={current.hint} />
            </p>
          ) : null}
          {revealed ? (
            <div className="border-t border-edge/60 pt-2 text-sm text-ink2">
              <StudyText text={current.back} />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {revealed ? (
              <>
                <Button
                  key="again"
                  variant="danger"
                  aria-keyshortcuts={keys ? '1' : undefined}
                  onClick={() => grade('again')}
                >
                  Again
                </Button>
                <Button
                  key="good"
                  ref={goodRef}
                  aria-keyshortcuts={keys ? '2' : undefined}
                  onClick={() => grade('good')}
                >
                  Good · {gradeLabel('good')}
                </Button>
                <Button
                  key="easy"
                  variant="primary"
                  aria-keyshortcuts={keys ? '3' : undefined}
                  onClick={() => grade('easy')}
                >
                  Easy · {gradeLabel('easy')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  key="show"
                  ref={showRef}
                  variant="primary"
                  aria-keyshortcuts={keys ? 'Space' : undefined}
                  onClick={reveal}
                >
                  Show answer
                </Button>
                {current.hint && !hinted ? (
                  <Button
                    key="hint"
                    variant="quiet"
                    onClick={() => {
                      keepFocus('show');
                      setHinted(true);
                    }}
                  >
                    Hint
                  </Button>
                ) : null}
              </>
            )}
            {link ? (
              <Button variant="quiet" onClick={() => host.navigate(link.path)}>
                <ExternalLink className="size-3.5" aria-hidden />
                {link.label}
              </Button>
            ) : null}
          </div>
          {keys ? <KeyHint revealed={revealed} /> : null}
        </article>
      ) : (
        <div ref={doneRef} tabIndex={-1} className="rounded-xl outline-none">
          <EmptyState
            title={reviewed ? 'Session complete' : 'Nothing due right now'}
            hint={
              Number.isFinite(nextDue)
                ? nextDue <= day
                  ? 'Some cards are due again today.'
                  : `Next review in ${days(nextDue - day)}.`
                : 'No cards studied yet.'
            }
            action={
              unseen > 0 || due > 0 ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    keepFocus('show');
                    setQueue(buildQueue(ids, log, day));
                    setReviewed(0);
                  }}
                >
                  {due > 0 ? 'Review due cards' : 'Study new cards'}
                </Button>
              ) : undefined
            }
          />
        </div>
      )}
    </div>
  );
}
