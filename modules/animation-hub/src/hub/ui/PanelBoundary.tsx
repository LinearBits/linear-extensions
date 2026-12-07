import { Component, createRef, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import {
  defaultStaleChunkHandler,
  HubHostContext,
  type HubCrashHandler,
  type HubStaleChunkHandler,
} from '../host/hostBridge';
import { focusLost } from './focus';
import { Button, EmptyState } from './primitives';
import { FOCUSABLE_SELECTOR } from '@linearbits/shared/ui/focusable';

interface PanelBoundaryProps {
  readonly children: ReactNode;
  /** Names the region in the fallback ("Could not show the gallery.") and the crash report. */
  readonly what: string;
  /** The boundary clears itself when any of these values changes (a selection, a panel). */
  readonly resetKeys?: readonly unknown[] | undefined;
  /**
   * Draws the failure instead of the standard notice; `() => null` hides the
   * region. A drawn fallback keeps the focus handling.
   */
  readonly fallback?: ((retry: () => void, error: Error) => ReactNode) | undefined;
  readonly onCrash?: HubCrashHandler | undefined;
  readonly onStaleChunkError?: HubStaleChunkHandler | undefined;
}

interface PanelBoundaryState {
  readonly error: Error | null;
}

function keysChanged(a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) {
  if (a === b) return false;
  if (!a || !b || a.length !== b.length) return true;
  return a.some((value, index) => !Object.is(value, b[index]));
}

const TABBABLE = FOCUSABLE_SELECTOR;

/** Where the failure stood, so a retry can find the first control of the region that replaced it. */
interface Spot {
  readonly parent: Element;
  readonly before: ChildNode | null;
  readonly after: ChildNode | null;
}

function firstTabbableAt({ parent, before, after }: Spot): HTMLElement | null {
  const start = before?.parentNode === parent ? before.nextSibling : parent.firstChild;
  const end = after?.parentNode === parent ? after : null;
  for (let node = start; node && node !== end; node = node.nextSibling) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.matches(TABBABLE)) return node;
    const inner = node.querySelector<HTMLElement>(TABBABLE);
    if (inner) return inner;
  }
  return null;
}

function landingAfterRetry(spot: Spot): HTMLElement | null {
  const inside = firstTabbableAt(spot);
  if (inside) return inside;
  if (!(spot.parent instanceof HTMLElement)) return null;
  if (!spot.parent.hasAttribute('tabindex')) spot.parent.tabIndex = -1;
  return spot.parent;
}

/**
 * Keeps a render error inside one Hub region (a docked panel, an animation's
 * own view or inspector): it shows a contained notice with a retry while the
 * rest of the Hub keeps working. The crash is reported, and a stale deploy
 * chunk reloads the page once. Only when the crash took the focused control
 * with it does focus move to the notice's first button; after a retry it goes
 * back to the region's first control.
 */
export class PanelBoundary extends Component<PanelBoundaryProps, PanelBoundaryState> {
  static override contextType = HubHostContext;
  declare context: React.ContextType<typeof HubHostContext>;
  override state: PanelBoundaryState = { error: null };
  private readonly fallbackRef = createRef<HTMLDivElement>();
  private restoreSpot: Spot | null = null;

  static getDerivedStateFromError(error: unknown): PanelBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  private handleStaleChunk(error: Error): boolean {
    const detector =
      this.props.onStaleChunkError ?? this.context?.onStaleChunkError ?? defaultStaleChunkHandler;
    return detector(error);
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    if (this.handleStaleChunk(error)) return;
    const crashHandler = this.props.onCrash ?? this.context?.onCrash;
    crashHandler?.(error, {
      where: 'animation-hub',
      tags: { panel: this.props.what },
      extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
    });
  }

  override getSnapshotBeforeUpdate(): Element | null {
    const active = document.activeElement;
    return active && active !== document.body ? active : null;
  }

  override componentDidUpdate(
    previous: PanelBoundaryProps,
    previousState: PanelBoundaryState,
    focused: Element | null,
  ) {
    const { error } = this.state;
    if (
      previousState.error !== null &&
      error !== null &&
      keysChanged(previous.resetKeys, this.props.resetKeys)
    ) {
      this.setState({ error: null });
      return;
    }
    if (
      previousState.error === null &&
      error !== null &&
      focused !== null &&
      !focused.isConnected &&
      focusLost()
    ) {
      const box = this.fallbackRef.current;
      const target =
        box?.querySelector<HTMLElement>('button:not([disabled])') ??
        box?.querySelector<HTMLElement>(TABBABLE);
      target?.focus({ preventScroll: true });
    } else if (previousState.error !== null && error === null) {
      const spot = this.restoreSpot;
      this.restoreSpot = null;
      if (spot?.parent.isConnected && focusLost()) {
        landingAfterRetry(spot)?.focus({ preventScroll: true });
      }
    }
  }

  private readonly retry = () => {
    const { error } = this.state;
    if (error && this.handleStaleChunk(error)) return;
    const box = this.fallbackRef.current;
    this.restoreSpot =
      box?.parentElement && box.contains(document.activeElement)
        ? { parent: box.parentElement, before: box.previousSibling, after: box.nextSibling }
        : null;
    this.setState({ error: null });
  };

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback, what } = this.props;
    if (fallback) {
      const drawn = fallback(this.retry, error);
      if (drawn === null || drawn === undefined || typeof drawn === 'boolean') return null;
      return (
        <div ref={this.fallbackRef} className="contents">
          {drawn}
        </div>
      );
    }
    return (
      <div ref={this.fallbackRef} role="alert" className="h-full min-h-0">
        <EmptyState
          icon={TriangleAlert}
          title={`Could not show ${what}.`}
          hint="The rest of the Hub still works."
        >
          <Button size="sm" variant="outline" icon={RotateCcw} onClick={this.retry}>
            Try again
          </Button>
        </EmptyState>
      </div>
    );
  }
}
