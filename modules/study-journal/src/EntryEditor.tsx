import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { PanelRightClose } from 'lucide-react';
import { Button, cn, Field, TextInput } from '@linearbits/sdk/ui';
import { INVARIANT_MAX, TAKEAWAY_MAX } from './journalClient';
import { ITEM_GAP, SectionCard } from './ui';

export interface EntryDraft {
  readonly itemId: string;
  readonly takeaway: string;
  readonly invariantNote: string;
}

/** The record-a-takeaway form beside the entries; Enter saves it. */
export function EntryEditor({
  draft,
  onChange,
  takeawayRef,
  saving,
  onSave,
  onHide,
}: {
  readonly draft: EntryDraft;
  readonly onChange: (draft: EntryDraft) => void;
  /** Lets the page move focus to the takeaway when an entry opens for editing. */
  readonly takeawayRef: RefObject<HTMLInputElement | null>;
  readonly saving: boolean;
  readonly onSave: () => void;
  readonly onHide: () => void;
}) {
  const itemRef = useRef<HTMLInputElement>(null);
  const [attempted, setAttempted] = useState(false);
  const itemMissing = !draft.itemId.trim();
  const takeawayMissing = !draft.takeaway.trim();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const firstMissing = itemMissing ? itemRef : takeawayMissing ? takeawayRef : null;
    if (firstMissing) {
      setAttempted(true);
      firstMissing.current?.focus();
      return;
    }
    setAttempted(false);
    onSave();
  };

  return (
    <SectionCard
      title="Record a takeaway"
      subtitle="Capture the core invariant that unlocked a problem or lesson."
      actions={
        <Button
          variant="quiet"
          size="icon"
          className="size-8"
          aria-label="Hide the editor"
          title="Hide the editor"
          onClick={onHide}
        >
          <PanelRightClose className="size-4 rtl:-scale-x-100" aria-hidden />
        </Button>
      }
    >
      <form noValidate onSubmit={submit} className={cn('flex flex-col', ITEM_GAP)}>
        <Field
          label="Problem or lesson ID"
          required
          hint="Letters, digits, “.”, “_”, “:” or “-”, as in two-sum."
          error={attempted && itemMissing ? 'Enter the problem or lesson ID.' : undefined}
        >
          <TextInput
            ref={itemRef}
            aria-label="Problem or lesson ID"
            placeholder="two-sum"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={draft.itemId}
            onChange={(event) => onChange({ ...draft, itemId: event.target.value })}
          />
        </Field>
        <Field
          label="Key takeaway"
          required
          error={attempted && takeawayMissing ? 'Write the takeaway in one sentence.' : undefined}
        >
          <TextInput
            ref={takeawayRef}
            aria-label="Key takeaway"
            placeholder="One clear sentence"
            maxLength={TAKEAWAY_MAX}
            value={draft.takeaway}
            onChange={(event) => onChange({ ...draft, takeaway: event.target.value })}
          />
        </Field>
        <Field label="Loop or structural invariant">
          <TextInput
            aria-label="Loop or structural invariant"
            placeholder="Optional, e.g. target stays in [lo, hi]"
            maxLength={INVARIANT_MAX}
            value={draft.invariantNote}
            onChange={(event) => onChange({ ...draft, invariantNote: event.target.value })}
          />
        </Field>
        <div className="pt-1">
          <Button variant="primary" type="submit" loading={saving}>
            Save entry
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
