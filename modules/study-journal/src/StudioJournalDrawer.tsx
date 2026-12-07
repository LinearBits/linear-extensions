import { useEffect, useRef, useState, type FormEvent } from 'react';
import { usePlatformContext, usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, Callout, Card, cn, Field, TextInput } from '@linearbits/sdk/ui';
import { useDiscardGuard } from './discardGuard';
import { formatDateTime, formatRelative } from './format';
import { useClockTick, useJournalHost, useSaveEntry } from './hooks';
import { INVARIANT_MAX, listJournalEntries, TAKEAWAY_MAX } from './journalClient';
import { ITEM_GAP } from './ui';

/** The note in the fields, always for one item, so another item's note never shows here. */
interface StudioDraft {
  readonly itemId: string;
  readonly takeaway: string;
  readonly invariantNote: string;
  /** The learner typed into it: a late or reloaded note for the item never replaces it. */
  readonly edited: boolean;
  /** The note as the journal holds it, to tell what is not saved yet. */
  readonly saved: { readonly takeaway: string; readonly invariantNote: string };
  readonly savedAt: string | null;
}

const blankDraft = (itemId: string): StudioDraft => ({
  itemId,
  takeaway: '',
  invariantNote: '',
  edited: false,
  saved: { takeaway: '', invariantNote: '' },
  savedAt: null,
});

export default function StudioJournalDrawer() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const activeItemId =
    context.problemId ??
    context.lessonId ??
    (host.state.getLocal<string>('lastOpenedItem', '') || 'scratch-note');

  const [stored, setStored] = useState(() => blankDraft(activeItemId));
  const draft = stored.itemId === activeItemId ? stored : blankDraft(activeItemId);
  const [failedItem, setFailedItem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const journal = useJournalHost();
  const { saving, save } = useSaveEntry();
  const takeawayRef = useRef<HTMLInputElement>(null);
  const unsaved =
    draft.takeaway.trim() !== draft.saved.takeaway ||
    draft.invariantNote.trim() !== draft.saved.invariantNote;
  const { guard, dialog } = useDiscardGuard(unsaved);

  useEffect(() => {
    let active = true;
    listJournalEntries(journal, activeItemId)
      .then((rows) => {
        if (!active) return;
        setFailedItem(null);
        const first = rows[0];
        const saved = {
          takeaway: first?.takeaway ?? '',
          invariantNote: first?.invariantNote ?? '',
        };
        const savedAt = first?.updatedAt ?? null;
        setStored((prev) =>
          prev.itemId === activeItemId && prev.edited
            ? { ...prev, saved, savedAt }
            : { itemId: activeItemId, ...saved, edited: false, saved, savedAt },
        );
      })
      .catch(() => {
        if (active) setFailedItem(activeItemId);
      });
    return () => {
      active = false;
    };
  }, [activeItemId, journal, attempt]);

  // Another item, or coming back to one whose load failed, shows no stale alert or field error.
  useEffect(
    () => () => {
      setFailedItem(null);
      setAttempted(false);
    },
    [activeItemId],
  );

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!draft.takeaway.trim()) {
      setAttempted(true);
      takeawayRef.current?.focus();
      return;
    }
    setAttempted(false);
    const { itemId, takeaway, invariantNote } = draft;
    const saved = await save({ itemId, takeaway, invariantNote, language: context.language ?? '' });
    if (!saved) return;
    setStored((prev) =>
      prev.itemId === itemId
        ? {
            ...prev,
            saved: { takeaway: saved.takeaway, invariantNote: saved.invariantNote },
            savedAt: saved.updatedAt,
          }
        : prev,
    );
    host.notify(`Saved journal note for ${itemId}.`, 'success');
  };

  const openAllNotes = () =>
    guard(
      {
        title: 'Discard your unsaved note?',
        body: `What you wrote for ${activeItemId} is not saved. Opening all notes discards it.`,
        confirmLabel: 'Discard note',
      },
      () => host.navigate('/erp/study-journal'),
    );

  useClockTick(draft.savedAt !== null && !unsaved);
  const savedWhen = draft.savedAt ? formatRelative(draft.savedAt, Date.now()) : null;

  return (
    <Card
      title={`Journal · ${activeItemId}`}
      subtitle="Capture what stays true on every step."
      actions={context.language ? <Badge tone="accent">{context.language}</Badge> : null}
    >
      <form
        noValidate
        onSubmit={(event) => void handleSave(event)}
        className={cn('flex flex-col', ITEM_GAP)}
      >
        {failedItem === activeItemId ? (
          <Callout tone="warn" role="alert" title="Your saved note could not be loaded">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0">Saving now replaces it.</span>
              <Button size="sm" onClick={() => setAttempt((count) => count + 1)}>
                Try again
              </Button>
            </div>
          </Callout>
        ) : null}
        <Field
          label="Takeaway"
          required
          dense
          error={attempted && !draft.takeaway.trim() ? 'Write a takeaway to save.' : undefined}
        >
          <TextInput
            ref={takeawayRef}
            aria-label="Studio takeaway"
            placeholder="One-line takeaway…"
            maxLength={TAKEAWAY_MAX}
            value={draft.takeaway}
            onChange={(event) =>
              setStored({ ...draft, takeaway: event.target.value, edited: true })
            }
          />
        </Field>
        <Field label="Invariant" dense>
          <TextInput
            aria-label="Studio invariant"
            placeholder="e.g. window [l..r] has at most k zeroes"
            maxLength={INVARIANT_MAX}
            value={draft.invariantNote}
            onChange={(event) =>
              setStored({ ...draft, invariantNote: event.target.value, edited: true })
            }
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button variant="primary" size="sm" type="submit" loading={saving}>
            Save note
          </Button>
          <Button variant="ghost" size="sm" onClick={openAllNotes}>
            All notes
          </Button>
        </div>
        <p role="status" className="min-h-4 text-[11px] text-ink3">
          {unsaved ? (
            'Not saved yet'
          ) : draft.savedAt ? (
            <>
              Saved{' '}
              {savedWhen ? (
                <time dateTime={draft.savedAt} title={formatDateTime(draft.savedAt) ?? undefined}>
                  {savedWhen}
                </time>
              ) : null}
            </>
          ) : null}
        </p>
      </form>
      {dialog}
    </Card>
  );
}
