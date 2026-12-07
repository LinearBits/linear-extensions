import { Pencil, Trash2 } from 'lucide-react';
import { Badge, Button } from '@linearbits/sdk/ui';
import { formatDateTime, formatDay, formatNumber } from './format';
import type { JournalEntry } from './journalClient';

export type EntryLayout = 'cards' | 'list';

export function JournalEntryCard({
  entry,
  layout,
  showInvariant,
  onEdit,
  onDelete,
}: {
  readonly entry: JournalEntry;
  readonly layout: EntryLayout;
  readonly showInvariant: boolean;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
}) {
  const updated = formatDay(entry.updatedAt);
  const actions = (
    <div data-print="hide" className="flex shrink-0 items-center gap-0.5">
      <Button
        variant="quiet"
        size="icon"
        className="size-8"
        aria-label={`Edit ${entry.itemId}`}
        title="Edit"
        onClick={onEdit}
      >
        <Pencil className="size-3.5" aria-hidden />
      </Button>
      <Button
        variant="quiet"
        size="icon"
        className="size-8"
        aria-label={`Delete ${entry.itemId}`}
        title="Delete"
        onClick={onDelete}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </Button>
    </div>
  );
  const title = (
    <h3 className="min-w-0 break-words pt-1.5 text-sm font-semibold text-ink">{entry.itemId}</h3>
  );
  const notes = (
    <>
      <p className="text-sm leading-relaxed text-ink">{entry.takeaway}</p>
      {showInvariant && entry.invariantNote ? (
        <p className="text-xs leading-relaxed text-ink3">Invariant: {entry.invariantNote}</p>
      ) : null}
    </>
  );
  const meta = (
    <>
      {entry.language ? <Badge>{entry.language}</Badge> : null}
      {entry.verifiedSolves > 0 ? (
        <Badge tone="good" className="tabular-nums">
          {`${formatNumber(entry.verifiedSolves)} verified`}
        </Badge>
      ) : null}
      {updated ? (
        <time
          dateTime={entry.updatedAt}
          title={formatDateTime(entry.updatedAt) ?? undefined}
          className="text-[11px] tabular-nums text-ink3"
        >
          {updated}
        </time>
      ) : null}
    </>
  );

  if (layout === 'list') {
    return (
      <li className="grid break-inside-avoid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b border-edge/60 py-2.5 last:border-b-0 md:grid-cols-[minmax(8rem,14rem)_minmax(0,1fr)_auto]">
        {title}
        <div className="col-span-2 row-start-2 flex min-w-0 flex-col gap-1 pt-1 md:col-span-1 md:col-start-2 md:row-start-1">
          {notes}
          <div className="flex flex-wrap items-center gap-1.5">{meta}</div>
        </div>
        <div className="col-start-2 row-start-1 md:col-start-3">{actions}</div>
      </li>
    );
  }
  return (
    <li className="flex h-full break-inside-avoid flex-col gap-2 rounded-xl border border-edge/70 bg-bg/40 p-3">
      <div className="flex items-start justify-between gap-2">
        {title}
        {actions}
      </div>
      {notes}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 [&>time]:ms-auto">
        {meta}
      </div>
    </li>
  );
}
