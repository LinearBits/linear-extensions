import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, Info, Film, Plus, Tag } from 'lucide-react';
import { Field } from '@linearbits/sdk/ui';
import { useHubBrowse } from '../model/HubProvider';
import { MiniStage } from '../preview/MiniStage';
import { difficultyTone } from '../model/tierMeta';
import { variantId } from '../model/serverErrors';
import { Button, Chip, EmptyState, FOCUS_RING } from '../ui/primitives';
import { HubSection } from '../ui/Section';
import { TagToggle, TierBadge } from '../ui/badges';
import { CatalogLoadFailed } from '../ui/catalogStates';
import { cn } from '../ui/cn';

const PULSE = 'animate-pulse rounded bg-panel2 motion-reduce:animate-none';

function DetailsSkeleton() {
  return (
    <div aria-busy="true" className="min-h-0 flex-1 overflow-hidden">
      <span className="sr-only">Loading details…</span>
      <div
        aria-hidden
        className="aspect-[16/9] w-full animate-pulse bg-panel2 motion-reduce:animate-none"
      />
      <div aria-hidden className="flex flex-col gap-2.5 p-(--hub-pad)">
        <div className={cn(PULSE, 'h-5 w-2/3')} />
        <div className={cn(PULSE, 'h-3 w-1/2')} />
        <div className="flex gap-1.5">
          <div className={cn(PULSE, 'h-5 w-20')} />
          <div className={cn(PULSE, 'h-5 w-14')} />
        </div>
        <div className={cn(PULSE, 'h-3 w-full')} />
        <div className={cn(PULSE, 'h-3 w-5/6')} />
      </div>
    </div>
  );
}

/** "Add animation" opens a one-field form for the new variant's label, in place. */
function AddAnimation({
  problemId,
  adding,
  disabled,
  onAdd,
}: {
  problemId: string;
  adding: boolean;
  disabled: boolean;
  onAdd: (label: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      openerRef.current?.focus();
    }
  }, [open]);

  const close = () => {
    restoreFocus.current = true;
    setOpen(false);
    setLabel('');
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (adding || disabled) return;
    const trimmed = label.trim();
    if (!trimmed) {
      setError('Enter a label for the new animation.');
      inputRef.current?.focus();
      return;
    }
    if (await onAdd(trimmed)) {
      close();
      return;
    }
    setError('Could not add the animation. The Activity panel has the details.');
    inputRef.current?.focus();
  };

  if (!open) {
    return (
      <Button
        ref={openerRef}
        size="sm"
        variant="outline"
        icon={Plus}
        loading={adding}
        disabled={disabled}
        className="mt-2 w-full"
        title="Add a second animation for this problem"
        onClick={() => setOpen(true)}
      >
        Add animation
      </Button>
    );
  }

  const trimmed = label.trim();
  return (
    <form
      noValidate
      aria-label="Add animation"
      onSubmit={(event) => void submit(event)}
      className="mt-2 flex flex-col gap-2 rounded-lg border border-edge bg-panel2 p-2.5"
    >
      <Field
        label="New animation label"
        required
        error={error ?? undefined}
        hint={
          trimmed
            ? `Saved as ${variantId(problemId, trimmed)}`
            : 'For example “Recursive” or “Two pointers”.'
        }
      >
        <input
          ref={inputRef}
          type="text"
          value={label}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setLabel(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            }
          }}
          className="h-8 w-full rounded-lg border border-edge bg-bg px-2.5 text-xs text-ink outline-none transition-colors placeholder:text-ink3 focus:border-accent/60 focus:ring-2 focus:ring-ring/30 aria-[invalid=true]:border-bad/60"
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={close} disabled={adding}>
          Cancel
        </Button>
        <Button
          size="sm"
          variant="primary"
          type="submit"
          icon={Plus}
          loading={adding}
          disabled={disabled}
        >
          Add
        </Button>
      </div>
    </form>
  );
}

export function DetailsPanel() {
  const {
    selected,
    selectedId,
    filters,
    toggleTag,
    siblings,
    selectedProblemId,
    selectedProblem,
    select,
    addVariant,
    addingVariant,
    serverStatus,
    loading,
    loadFailed,
    reload,
  } = useHubBrowse();
  const defaultAnimationId = selectedProblem?.defaultAnimation ?? selectedProblemId;

  if (!selected && selectedId && loading) return <DetailsSkeleton />;
  if (!selected && selectedId && loadFailed) {
    return <CatalogLoadFailed onRetry={() => void reload()} />;
  }
  if (!selected) {
    return (
      <EmptyState icon={Info} title="Details" hint="Select an animation to see its metadata." />
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <MiniStage meta={selected} className="aspect-[16/9] w-full" />

      <div className="flex flex-col gap-(--hub-section-gap) p-(--hub-pad)">
        <div className="flex flex-col gap-2.5">
          <div>
            <h2 className="text-base font-semibold leading-tight text-ink">{selected.title}</h2>
            <p className="mt-1 break-all font-mono text-[11px] text-ink3">{selected.id}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <TierBadge tier={selected.tier} />
            {selected.difficulty && (
              <Chip tone={difficultyTone(selected.difficulty)}>{selected.difficulty}</Chip>
            )}
            {selected.number && <Chip tone="ink3">#{selected.number}</Chip>}
          </div>

          {selected.summary && (
            <p className="text-xs leading-relaxed text-ink2">{selected.summary}</p>
          )}
        </div>

        {selected.tags && selected.tags.length > 0 && (
          <HubSection title="Tags" icon={Tag} count={selected.tags.length}>
            <div className="flex flex-wrap gap-1 px-1">
              {selected.tags.map((t) => {
                const active = filters.tags.includes(t);
                return (
                  <TagToggle
                    key={t}
                    active={active}
                    onClick={() => toggleTag(t)}
                    title={active ? 'Remove tag filter' : 'Filter by tag'}
                  >
                    {t}
                  </TagToggle>
                );
              })}
            </div>
          </HubSection>
        )}

        {/* A problem owns an ordered animations[] list; more than one means variants. */}
        {selectedProblemId && (
          <HubSection title="Animations" icon={Film} count={siblings.length}>
            <div className="flex flex-col gap-1">
              {siblings.map((a) => {
                const active = a.id === selectedId;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => select(a.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-start text-xs transition-colors',
                      FOCUS_RING,
                      active
                        ? 'border-accent/50 bg-accent/10 text-ink'
                        : 'border-edge text-ink2 hover:border-edge2 hover:text-ink',
                    )}
                  >
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-panelup text-ink3">
                      <Film className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{a.variant ?? a.title}</span>
                      <span className="block truncate font-mono text-[10px] text-ink3">{a.id}</span>
                    </span>
                    {a.id === defaultAnimationId && <Chip tone="accent">default</Chip>}
                  </button>
                );
              })}
            </div>
            <AddAnimation
              key={selectedProblemId}
              problemId={selectedProblemId}
              adding={addingVariant}
              disabled={serverStatus !== 'online'}
              onAdd={addVariant}
            />
          </HubSection>
        )}

        {selected.source && (
          <a
            href={selected.source}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'inline-flex items-center gap-1.5 self-start rounded text-xs text-accent hover:underline',
              FOCUS_RING,
            )}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Source reference
          </a>
        )}
      </div>
    </div>
  );
}
