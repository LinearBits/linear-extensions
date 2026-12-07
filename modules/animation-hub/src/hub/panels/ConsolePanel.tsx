import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, ListChecks, Terminal } from 'lucide-react';
import { useHub } from '../model/HubProvider';
import { useHubPref } from '../model/useHubPref';
import { countOf, formatClock, formatCount, formatStamp } from '../model/format';
import {
  Button,
  EmptyState,
  FOCUS_RING,
  PanelToolbar,
  Segmented,
  type SegmentedOption,
} from '../ui/primitives';
import { cn } from '../ui/cn';
import type { ActivityEntry, ActivityLevel } from '../model/types';

const DOT: Record<ActivityLevel, string> = {
  info: 'bg-ink3',
  good: 'bg-good',
  warn: 'bg-warn',
  bad: 'bg-bad',
};

const FILTERS = ['all', 'issues'] as const;
type ActivityFilter = (typeof FILTERS)[number];

/** Warnings and failures: what an author scans the log for after a save or rebuild. */
function isIssue(entry: ActivityEntry): boolean {
  return entry.level === 'warn' || entry.level === 'bad';
}

/** Live activity log — save / build events with expandable output. */
export function ConsolePanel() {
  const { activity } = useHub();
  const logRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [filter, setFilter] = useHubPref<ActivityFilter>('console.filter', 'all', FILTERS);
  const issues = useMemo(() => activity.filter(isIssue), [activity]);
  const shown = filter === 'issues' ? issues : activity;

  // Key on the newest entry id, not length — the log is capped at 50 so length
  // stops changing while events keep arriving. Scroll the log itself:
  // scrollIntoView also scrolled every ancestor, dragging the page to the panel.
  const lastId = shown[shown.length - 1]?.id;
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lastId]);

  if (!activity.length) {
    return (
      <EmptyState
        icon={Terminal}
        title="Activity"
        hint="Save and Rebuild events show up here with build output."
      />
    );
  }

  const filterOptions: SegmentedOption<ActivityFilter>[] = [
    { value: 'all', label: `All ${formatCount(activity.length)}`, title: 'Every event' },
    {
      value: 'issues',
      label: `Issues ${formatCount(issues.length)}`,
      title: 'Warnings and failures only',
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelToolbar
        label="Activity controls"
        start={
          <span className="text-[11px] tabular-nums text-ink3">
            {countOf(activity.length, 'event')}
          </span>
        }
        end={
          <Segmented
            label="Show events"
            options={filterOptions}
            value={filter}
            onChange={setFilter}
          />
        }
      />
      {shown.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No warnings or failures"
          hint="Every save and rebuild so far went through."
        >
          <Button size="sm" variant="outline" onClick={() => setFilter('all')} className="mt-1">
            Show all events
          </Button>
        </EmptyState>
      ) : (
        <div
          ref={logRef}
          className="min-h-0 flex-1 overflow-auto px-(--hub-pad) py-3 font-mono text-[11px] leading-relaxed"
        >
          {shown.map((e) => (
            <div key={e.id}>
              <button
                type="button"
                disabled={!e.detail}
                aria-expanded={e.detail ? expanded === e.id : undefined}
                onClick={() => setExpanded((x) => (x === e.id ? null : e.id))}
                className={cn(
                  'flex w-full items-start gap-2.5 rounded-md px-2 py-1 text-start',
                  FOCUS_RING,
                  e.detail ? 'hover:bg-panelup' : 'cursor-default',
                )}
              >
                <span className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', DOT[e.level])} />
                <time
                  dateTime={new Date(e.time).toISOString()}
                  title={formatStamp(e.time)}
                  className="shrink-0 tabular-nums text-ink3"
                >
                  {formatClock(e.time)}
                </time>
                <span
                  className={cn(
                    'min-w-0 flex-1',
                    e.level === 'bad' ? 'text-bad' : e.level === 'good' ? 'text-good' : 'text-ink2',
                  )}
                >
                  {e.msg}
                </span>
                {e.detail && (
                  <ChevronRight
                    aria-hidden
                    className={cn(
                      'mt-0.5 h-3.5 w-3.5 shrink-0 text-ink3 transition-transform motion-reduce:transition-none',
                      expanded === e.id ? 'rotate-90' : 'rtl:rotate-180',
                    )}
                  />
                )}
              </button>
              {e.detail && expanded === e.id && (
                <pre className="mx-2 mb-1.5 mt-0.5 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-edge bg-panel2 p-2 text-[10px] text-ink3">
                  {e.detail}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
