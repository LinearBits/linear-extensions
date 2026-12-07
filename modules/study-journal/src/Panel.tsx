import { NotebookPen } from 'lucide-react';
import { usePlatformContext, usePlatformHost } from '@linearbits/sdk';
import { Button, cn, EmptyState, Skeleton } from '@linearbits/sdk/ui';
import { countOf, formatNumber } from './format';
import { useJournalEntries } from './hooks';
import { ITEM_GAP, LoadFailed } from './ui';

const PANEL_LIMIT = 3;

export default function Panel() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const journal = useJournalEntries(context.problemId ?? undefined);
  const openJournal = () => host.navigate('/erp/study-journal');

  if (journal.status === 'loading') {
    return (
      <div
        role="status"
        aria-label="Loading journal notes"
        className={cn('flex flex-col p-3', ITEM_GAP)}
      >
        {[0, 1].map((index) => (
          <Skeleton key={index} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  }

  if (journal.status === 'error') {
    return (
      <div className="p-3">
        <LoadFailed
          title="Journal notes could not be loaded"
          hint="Check your connection, then try again."
          onRetry={journal.retry}
        />
      </div>
    );
  }

  const { entries } = journal;
  if (entries.length === 0) {
    return (
      <div className="p-3">
        <EmptyState
          icon={<NotebookPen />}
          title="No journal notes yet"
          hint="Use the Journal chip in the Studio bar to capture an invariant."
          action={
            <Button size="sm" onClick={openJournal}>
              Open Journal
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col p-3 text-sm', ITEM_GAP)}>
      <ul aria-label="Journal notes" className="flex flex-col gap-2">
        {entries.slice(0, PANEL_LIMIT).map((entry) => (
          <li key={entry.itemId} className="rounded-xl border border-edge bg-panel2/40 p-2.5">
            <p className="text-xs font-semibold text-ink [overflow-wrap:anywhere]">
              {entry.itemId}
            </p>
            <p className="mt-0.5 text-xs text-ink2">{entry.takeaway}</p>
            {entry.invariantNote ? (
              <p className="mt-1 text-[11px] text-ink3">Invariant: {entry.invariantNote}</p>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] tabular-nums text-ink3">
          {entries.length > PANEL_LIMIT
            ? `${formatNumber(PANEL_LIMIT)} of ${countOf(entries.length, 'note')}`
            : countOf(entries.length, 'note')}
        </span>
        <Button size="xs" variant="quiet" onClick={openJournal}>
          Open Journal
        </Button>
      </div>
    </div>
  );
}
