import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { BookMarked, NotebookPen } from 'lucide-react';
import { usePlatformContext, usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, cn, ConfirmDialog } from '@linearbits/sdk/ui';
import { usePageKeys } from './controls';
import { useDiscardGuard } from './discardGuard';
import { EntriesPanel } from './EntriesPanel';
import { EntryEditor, type EntryDraft } from './EntryEditor';
import { queryItemId } from './entryView';
import { useJournalEntries, usePref, useSaveEntry } from './hooks';
import { deleteJournalEntry, type JournalEntry } from './journalClient';
import { PAGE_PAD, SECTION_GAP } from './ui';

const EDITOR_OPEN_KEY = 'pref.editor-open';

const NO_ENTRIES: readonly JournalEntry[] = [];

export default function HomePage() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const journal = useJournalEntries();
  const entries = journal.status === 'ready' ? journal.entries : NO_ENTRIES;
  const { status } = journal;
  const [draft, setDraft] = useState<EntryDraft>(() => ({
    itemId: queryItemId(context.search) ?? context.problemId ?? context.lessonId ?? '',
    takeaway: '',
    invariantNote: '',
  }));
  const [editorPref, setEditorPref] = usePref(EDITOR_OPEN_KEY, true);
  // A deep link shows the editor for this visit without changing the remembered choice.
  const [editorLinked, setEditorLinked] = useState(false);
  const editorOpen = editorPref || editorLinked;
  const [focusRequest, setFocusRequest] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<JournalEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { saving, save } = useSaveEntry();
  const prefilledSearch = useRef<string | undefined>(undefined);
  const entriesHeading = useRef<HTMLHeadingElement>(null);
  const takeawayRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusRequest) takeawayRef.current?.focus();
  }, [focusRequest]);

  const openEditor = (entry?: JournalEntry) => {
    if (entry) {
      setDraft({
        itemId: entry.itemId,
        takeaway: entry.takeaway,
        invariantNote: entry.invariantNote,
      });
    }
    setEditorPref(true);
    setFocusRequest((count) => count + 1);
  };

  const savedDraft = entries.find((row) => row.itemId === draft.itemId.trim());
  const unsaved =
    Boolean(draft.takeaway.trim() || draft.invariantNote.trim()) &&
    (draft.takeaway !== (savedDraft?.takeaway ?? '') ||
      draft.invariantNote !== (savedDraft?.invariantNote ?? ''));

  const { guard, dialog: discardDialog } = useDiscardGuard(unsaved);
  const draftName = draft.itemId.trim() || 'a new entry';

  const editEntry = (entry: JournalEntry) =>
    guard(
      {
        title: 'Replace your unsaved note?',
        body: `What you wrote for ${draftName} is not saved. Editing ${entry.itemId} replaces it.`,
        confirmLabel: 'Replace note',
      },
      () => openEditor(entry),
    );

  const fillLinked = useEffectEvent((target: string, fill: () => void) => {
    if (draft.itemId === target) {
      fill();
      return;
    }
    guard(
      {
        title: 'Replace your unsaved note?',
        body: `What you wrote for ${draftName} is not saved. Opening ${target} replaces it.`,
        confirmLabel: 'Replace note',
      },
      fill,
    );
  });

  // A ?item= deep link fills the form once its entries have loaded, not again after each save;
  // after a failed load it opens the editor and fills the rest once a retry succeeds, unless
  // the learner has started writing that item's note meanwhile. A link opened on the open
  // page asks before it replaces another item's unsaved note.
  useEffect(() => {
    const target = queryItemId(context.search);
    if (!target) {
      prefilledSearch.current = undefined;
      return;
    }
    if (status === 'loading' || prefilledSearch.current === context.search) return;
    if (status === 'ready') prefilledSearch.current = context.search;
    setEditorLinked(true);
    const match = entries.find((row) => row.itemId === target);
    fillLinked(target, () =>
      setDraft((prev) =>
        prev.itemId === target && (prev.takeaway || prev.invariantNote)
          ? prev
          : {
              itemId: target,
              takeaway: match?.takeaway ?? '',
              invariantNote: match?.invariantNote ?? '',
            },
      ),
    );
  }, [context.search, entries, status]);

  const backToLearn = () =>
    guard(
      {
        title: 'Discard your unsaved note?',
        body: `What you wrote for ${draftName} is not saved. Going back to Learn discards it.`,
        confirmLabel: 'Discard note',
      },
      () => host.navigate('/learn'),
    );

  usePageKeys({ n: () => openEditor() });

  const hideEditor = () => {
    setEditorPref(false);
    setEditorLinked(false);
  };

  const handleSave = async () => {
    if (saving || !draft.itemId.trim() || !draft.takeaway.trim()) return;
    const submitted = draft;
    const saved = await save({ ...submitted, language: context.language ?? '' });
    if (!saved) return;
    journal.update((rows) => [saved, ...rows.filter((row) => row.itemId !== saved.itemId)]);
    setDraft((prev) => (prev === submitted ? { ...prev, takeaway: '', invariantNote: '' } : prev));
    host.notify('Saved Study Journal entry.', 'success');
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { itemId } = pendingDelete;
    setDeleting(true);
    try {
      await deleteJournalEntry(host, itemId);
      journal.update((rows) => rows.filter((row) => row.itemId !== itemId));
      host.notify(`Deleted the journal entry for ${itemId}.`, 'success');
      setPendingDelete(null);
    } catch {
      host.notify('Could not delete the Study Journal entry.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className={cn('mx-auto flex w-full max-w-6xl flex-col', PAGE_PAD, SECTION_GAP)}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <BookMarked className="size-5 text-accent" aria-hidden />
          <h1 className="text-2xl font-bold text-ink">Study Journal</h1>
          <Badge tone={host.viewer.signedIn ? 'good' : 'neutral'}>
            {host.viewer.signedIn ? 'Cloud synced' : 'Device draft'}
          </Badge>
        </div>
        <div data-print="hide" className="flex flex-wrap items-center gap-2">
          {editorOpen ? null : (
            <Button variant="primary" aria-keyshortcuts="n" onClick={() => openEditor()}>
              <NotebookPen className="size-3.5" aria-hidden />
              Record a takeaway
            </Button>
          )}
          <Button variant="ghost" onClick={backToLearn}>
            Back to Learn
          </Button>
        </div>
      </header>

      <div
        className={cn(
          'grid items-start',
          SECTION_GAP,
          editorOpen && 'lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]',
        )}
      >
        {editorOpen ? (
          <aside
            aria-label="Journal editor"
            data-print="hide"
            className="lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1"
          >
            <EntryEditor
              draft={draft}
              onChange={setDraft}
              takeawayRef={takeawayRef}
              saving={saving}
              onSave={() => void handleSave()}
              onHide={hideEditor}
            />
          </aside>
        ) : null}

        <EntriesPanel
          headingRef={entriesHeading}
          status={journal.status}
          entries={entries}
          onRetry={journal.retry}
          onCreate={() => openEditor()}
          onEdit={editEntry}
          onDelete={setPendingDelete}
        />
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this journal entry?"
        body={`The takeaway and invariant saved for ${pendingDelete?.itemId ?? ''} will be removed. This cannot be undone.`}
        confirmLabel="Delete entry"
        busy={deleting}
        restoreFocusTo={entriesHeading}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />

      {discardDialog}
    </section>
  );
}
