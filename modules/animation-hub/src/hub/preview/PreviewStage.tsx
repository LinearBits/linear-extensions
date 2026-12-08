import { useMemo } from 'react';
import {
  Captions,
  ChevronDown,
  Film,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  TriangleAlert,
} from 'lucide-react';
import { useHubPref } from '../model/useHubPref';
import { formatCount, formatRate } from '../model/format';
import {
  Button,
  EmptyState,
  IconButton,
  PanelToolbar,
  Segmented,
  Spinner,
  type SegmentedOption,
} from '../ui/primitives';
import { PanelBoundary } from '../ui/PanelBoundary';
import { FitBox } from './FitBox';
import { usePreview } from './PreviewProvider';

const SPEED_OPTIONS: SegmentedOption<string>[] = [0.5, 1, 2].map((speed) => ({
  value: String(speed),
  label: formatRate(speed),
}));

export function PreviewStage() {
  const {
    id,
    plugin,
    loading,
    error,
    retry,
    previewNonce,
    inputs,
    inputIdx,
    setInputIdx,
    frames,
    frame,
    player,
  } = usePreview();
  const [showCaptions, setShowCaptions] = useHubPref('preview.captions', true);
  const hasCaptions = useMemo(
    () => frames.some((f) => Boolean(f.move.caption || f.move.note)),
    [frames],
  );

  if (!id) {
    return (
      <EmptyState
        icon={Film}
        title="Live preview"
        hint="Pick an animation to watch it run frame by frame."
      />
    );
  }
  if (loading) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner label={`Loading ${id}…`} />
      </div>
    );
  }
  if (error) {
    return (
      <EmptyState icon={TriangleAlert} title="Could not load preview" hint={error}>
        {retry && (
          <Button size="sm" variant="outline" icon={RotateCcw} onClick={retry} className="mt-1">
            Try again
          </Button>
        )}
      </EmptyState>
    );
  }
  if (!plugin || !plugin.View) {
    return <EmptyState icon={Film} title="No view for this animation" hint={id} />;
  }

  const View = plugin.View;
  const isStatic = plugin.meta.static;
  const total = frames.length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {(inputs.length > 1 || hasCaptions) && (
        <PanelToolbar
          label="Preview controls"
          className="min-h-10 py-1.5"
          start={
            inputs.length > 1 && (
              <label className="flex min-w-0 items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-ink3">Input</span>
                <span className="relative flex min-w-0 items-center">
                  <select
                    aria-label="Sample input"
                    value={inputIdx}
                    title={inputs[inputIdx]?.hint ?? inputs[inputIdx]?.label}
                    onChange={(event) => setInputIdx(Number(event.target.value))}
                    className="h-7 min-w-0 max-w-[22rem] appearance-none truncate rounded-md border border-edge bg-panel2 ps-2 pe-6 font-mono text-[11px] text-ink2 outline-none transition-colors hover:border-edge2 hover:text-ink focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-ring/70"
                  >
                    {inputs.map((inp, idx) => (
                      <option key={inp.id} value={idx}>
                        {inp.label?.trim() || `Example ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    aria-hidden
                    className="pointer-events-none absolute end-1.5 h-3 w-3 text-ink3"
                  />
                </span>
              </label>
            )
          }
          end={
            hasCaptions && (
              <IconButton
                icon={Captions}
                label="Show captions"
                size="xs"
                active={showCaptions}
                onClick={() => setShowCaptions(!showCaptions)}
              />
            )
          }
        />
      )}

      {/* stage — the whole frame is scaled to fit so nothing overflows */}
      <div className="relative min-h-0 flex-1">
        {frame ? (
          <>
            <PanelBoundary what="this animation" resetKeys={[id, inputIdx, previewNonce]}>
              <FitBox key={id ?? ''} className="p-3">
                <div className="animate-fade-in motion-reduce:animate-none">
                  <View
                    frame={frame}
                    previousFrame={player.index > 0 ? (frames[player.index - 1] ?? null) : null}
                  />
                </div>
              </FitBox>
            </PanelBoundary>
            {showCaptions && (frame.move.caption || frame.move.note) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center px-4">
                <p className="max-w-xl rounded-full border border-edge/80 bg-panel/85 px-3.5 py-1 text-center text-[11px] leading-snug text-ink2 shadow-sm backdrop-blur-md -webkit-backdrop-blur-md">
                  {frame.move.caption || frame.move.note}
                </p>
              </div>
            )}
          </>
        ) : (
          <EmptyState
            icon={Film}
            title="No frames recorded"
            hint="This input produced an empty timeline."
          />
        )}
      </div>

      {!isStatic && total > 1 && (
        <div
          role="group"
          aria-label="Playback"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-edge bg-panel/40 px-(--hub-pad) py-1.5 backdrop-blur-sm -webkit-backdrop-blur-sm"
        >
          <IconButton icon={SkipBack} label="Previous frame" onClick={player.prev} />
          <IconButton
            icon={player.index >= total - 1 ? RotateCcw : player.isPlaying ? Pause : Play}
            label={player.index >= total - 1 ? 'Replay' : player.isPlaying ? 'Pause' : 'Play'}
            onClick={player.togglePlay}
            active={player.isPlaying}
          />
          <IconButton icon={SkipForward} label="Next frame" onClick={player.next} />
          <input
            type="range"
            min={0}
            max={Math.max(total - 1, 0)}
            value={player.index}
            onChange={(e) => player.goTo(Number(e.target.value))}
            aria-label="Frame scrubber"
            aria-valuetext={`Frame ${formatCount(player.index + 1)} of ${formatCount(total)}`}
            className="h-1 min-w-24 flex-1 cursor-pointer appearance-none rounded-full bg-edge accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
          />
          <Segmented
            label="Playback pace"
            options={SPEED_OPTIONS}
            value={String(player.speed)}
            onChange={(speed) => player.setSpeed(Number(speed))}
          />
          <span className="w-14 shrink-0 text-end font-mono text-[11px] tabular-nums text-ink3">
            {formatCount(player.index + 1)}/{formatCount(total)}
          </span>
        </div>
      )}
    </div>
  );
}
