import { useEffect, useMemo, useRef } from 'react';
import { Braces, Bug, PanelsTopLeft, RotateCcw, TriangleAlert, WrapText } from 'lucide-react';
import { usePreview } from '../preview/PreviewProvider';
import { useHubPref } from '../model/useHubPref';
import { formatCount } from '../model/format';
import {
  Button,
  EmptyState,
  FOCUS_RING,
  IconButton,
  PanelToolbar,
  Segmented,
  type SegmentedOption,
} from '../ui/primitives';
import { PanelBoundary } from '../ui/PanelBoundary';
import { focusLost } from '../ui/focus';
import { cn } from '../ui/cn';

const VIEWS = ['plugin', 'state'] as const;
type InspectorView = (typeof VIEWS)[number];

const VIEW_OPTIONS: SegmentedOption<InspectorView>[] = [
  {
    value: 'plugin',
    icon: PanelsTopLeft,
    label: 'Inspector',
    title: "The animation's own inspector",
  },
  { value: 'state', icon: Braces, label: 'State', title: 'Raw frame state as JSON' },
];

/** Reflects the currently-playing frame — the plugin's own inspector if it has
 *  one, otherwise (or on request) a readable JSON dump of the frame state. */
export function InspectorPanel() {
  const { id, previewNonce, plugin, frame, frames, player } = usePreview();
  const [view, setView] = useHubPref<InspectorView>('inspector.view', 'plugin', VIEWS);
  const [wrap, setWrap] = useHubPref('inspector.wrap', true);
  const Inspector = plugin?.Inspector;
  const showState = !Inspector || view === 'state';
  const stateRef = useRef<HTMLDivElement>(null);
  const landOnState = useRef(false);

  useEffect(() => {
    if (!showState || !landOnState.current) return;
    landOnState.current = false;
    if (focusLost()) stateRef.current?.focus({ preventScroll: true });
  }, [showState]);

  // Pretty-printing a large frame state is this panel's real cost, and it
  // re-renders on every dock resize frame; only a new frame needs it again.
  const json = useMemo(() => {
    if (!frame || !showState) return '';
    const state = (frame as { state?: unknown }).state ?? frame;
    try {
      return JSON.stringify(state, null, 2);
    } catch {
      return String(state);
    }
  }, [frame, showState]);

  if (!plugin || !frame) {
    return (
      <EmptyState
        icon={Bug}
        title="Inspector"
        hint="Play an animation to inspect its frame state."
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelToolbar
        label="Inspector controls"
        start={
          <span className="text-[11px] tabular-nums text-ink3">
            Frame {formatCount(player.index + 1)} of {formatCount(frames.length)}
          </span>
        }
        end={
          <>
            {Inspector && (
              <Segmented
                label="Inspector view"
                options={VIEW_OPTIONS}
                value={view}
                onChange={setView}
              />
            )}
            {showState && (
              <IconButton
                icon={WrapText}
                label="Wrap long lines"
                size="xs"
                active={wrap}
                onClick={() => setWrap(!wrap)}
              />
            )}
          </>
        }
      />
      <div
        ref={stateRef}
        className={cn(
          'min-h-0 flex-1 overflow-auto p-(--hub-pad)',
          FOCUS_RING,
          'focus-visible:ring-inset',
        )}
        {...(showState ? { role: 'region', 'aria-label': 'Frame state', tabIndex: 0 } : {})}
      >
        {showState ? (
          <>
            {frame.move?.caption && (
              <p className="mb-2 text-[11px] text-ink2">{frame.move.caption}</p>
            )}
            <pre
              className={cn(
                'rounded-lg border border-edge bg-panel2 p-3 font-mono text-[11px] leading-relaxed text-ink2',
                wrap ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto whitespace-pre',
              )}
            >
              {json}
            </pre>
          </>
        ) : (
          Inspector && (
            <PanelBoundary
              what="the animation's inspector"
              resetKeys={[id, previewNonce]}
              fallback={(retry) => (
                <div role="alert">
                  <EmptyState
                    icon={TriangleAlert}
                    title="Could not show the animation's inspector."
                    hint="Its raw frame state is still available."
                  >
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        icon={Braces}
                        onClick={() => {
                          landOnState.current = true;
                          setView('state');
                        }}
                      >
                        Show state
                      </Button>
                      <Button size="sm" variant="outline" icon={RotateCcw} onClick={retry}>
                        Try again
                      </Button>
                    </div>
                  </EmptyState>
                </div>
              )}
            >
              <Inspector frame={frame} selectedNode={null} />
            </PanelBoundary>
          )
        )}
      </div>
    </div>
  );
}
