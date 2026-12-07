import { Component, createRef, Fragment, useEffect, useRef, type ReactNode } from 'react';
import { BookOpen, RotateCw } from 'lucide-react';
import { usePlatformHost } from '@linearbits/sdk';
import { Button, Callout, cn, FOCUSABLE_SELECTOR, SkeletonText } from '@linearbits/sdk/ui';
import type { Loaded } from './useLoad';

const INLINE_MARKUP = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/;

/** Pack prose: keeps its line breaks and renders `code` and **bold** spans. */
export function StudyText({
  text,
  className,
}: {
  readonly text: string;
  readonly className?: string;
}) {
  return (
    <span className={cn('whitespace-pre-wrap', className)}>
      {text.split(INLINE_MARKUP).map((part, index) => {
        if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
        return part.startsWith('`') ? (
          <code
            key={index}
            dir="ltr"
            className="rounded bg-panel2 px-1 font-mono text-[0.92em] text-ink"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          <strong key={index} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>
        );
      })}
    </span>
  );
}

export function CodeBlock({ code, label }: { readonly code: string; readonly label?: string }) {
  return (
    <pre
      aria-label={label}
      dir="ltr"
      className="overflow-x-auto rounded-lg border border-edge/70 bg-panel2 p-2.5 font-mono text-xs leading-relaxed text-ink"
    >
      {code}
    </pre>
  );
}

/** Buttons that open the lessons or problems a pack references by catalog item id. */
export function ItemLinks({ ids }: { readonly ids: readonly string[] }) {
  const host = usePlatformHost();
  if (!ids.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <Button
          key={id}
          size="xs"
          variant="quiet"
          onClick={() => host.navigate(host.courseStudy.itemPath(id))}
        >
          <BookOpen className="size-3.5" aria-hidden />
          {id}
        </Button>
      ))}
    </div>
  );
}

/** A part of the Workbench that failed, said plainly, with the way to try it again. */
function Failed({
  title,
  detail,
  onRetry,
  takeFocus = false,
}: {
  readonly title: string;
  readonly detail: string;
  readonly onRetry: () => void;
  /** Moves focus to Try again when the failure took the focused control away. */
  readonly takeFocus?: boolean;
}) {
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus && document.activeElement === document.body) retryRef.current?.focus();
  }, [takeFocus]);
  return (
    <Callout tone="bad" role="alert" title={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">{detail}</span>
        <Button ref={retryRef} size="sm" onClick={onRetry}>
          <RotateCw className="size-3.5" aria-hidden />
          Try again
        </Button>
      </div>
    </Callout>
  );
}

interface BoundaryProps {
  /** What it shows, as in "Could not show the glossary." */
  readonly what: string;
  /** Another tab, course or tool clears a failure. */
  readonly resetKey: string;
  readonly children: ReactNode;
}

interface BoundaryState {
  readonly failed: boolean;
  readonly resetKey: string;
}

const TABBABLE = FOCUSABLE_SELECTOR;

/**
 * Keeps one broken tab or tool (a course pack's data the Workbench cannot draw)
 * from blanking the rest of the Workbench: the course picker, the tabs and the
 * other tools keep working.
 */
export class StudyBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false, resetKey: this.props.resetKey };
  private readonly box = createRef<HTMLDivElement>();
  /** Try again had focus: once the part draws again, focus goes back into it. */
  private refocus = false;

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: BoundaryProps,
    state: BoundaryState,
  ): Partial<BoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }

  /** A pure SDK module has no reporter of its own: the page's error handlers get the crash. */
  override componentDidCatch(error: Error) {
    if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
  }

  override componentDidUpdate(_props: BoundaryProps, previous: BoundaryState) {
    const refocus = this.refocus;
    this.refocus = false;
    if (
      refocus &&
      previous.failed &&
      !this.state.failed &&
      document.activeElement === document.body
    ) {
      this.box.current?.querySelector<HTMLElement>(TABBABLE)?.focus();
    }
  }

  private readonly retry = () => {
    this.refocus = this.box.current?.contains(document.activeElement) ?? false;
    this.setState({ failed: false });
  };

  override render(): ReactNode {
    return (
      <div ref={this.box} className="contents">
        {this.state.failed ? (
          <Failed
            title={`Could not show ${this.props.what}.`}
            detail="The rest of the Workbench still works."
            onRetry={this.retry}
            takeFocus
          />
        ) : (
          this.props.children
        )}
      </div>
    );
  }
}

export function NotReady({
  loaded,
  what,
  onRetry,
}: {
  readonly loaded: Exclude<Loaded<unknown>, { readonly status: 'ready' }>;
  readonly what: string;
  readonly onRetry: () => void;
}) {
  if (loaded.status === 'loading') {
    return (
      <div role="status" aria-label={`Loading the ${what}`}>
        <SkeletonText lines={4} />
      </div>
    );
  }
  return (
    <Failed title={`The ${what} could not be loaded`} detail={loaded.message} onRetry={onRetry} />
  );
}
