import { useEffect, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '@linearbits/sdk/ui';

/** What the learner is asked before a step that would drop the note they have not saved. */
interface DiscardPrompt {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
}

/**
 * Protects a note that is not saved. While `dirty`, closing or reloading the tab
 * asks first (the browser's own prompt), and `guard(prompt, proceed)` asks before
 * running `proceed`; when the note is saved or empty it runs at once. Render
 * `dialog` once beside the form.
 */
export function useDiscardGuard(dirty: boolean): {
  readonly guard: (prompt: DiscardPrompt, proceed: () => void) => void;
  readonly dialog: ReactNode;
} {
  const [asking, setAsking] = useState<(DiscardPrompt & { readonly proceed: () => void }) | null>(
    null,
  );

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const guard = (prompt: DiscardPrompt, proceed: () => void) => {
    if (dirty) setAsking({ ...prompt, proceed });
    else proceed();
  };

  const dialog = (
    <ConfirmDialog
      open={asking !== null}
      title={asking?.title ?? ''}
      body={asking?.body ?? ''}
      confirmLabel={asking?.confirmLabel ?? ''}
      onConfirm={() => {
        setAsking(null);
        asking?.proceed();
      }}
      onClose={() => setAsking(null)}
    />
  );
  return { guard, dialog };
}
