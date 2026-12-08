import { Pause, Play, RotateCcw } from 'lucide-react';
import type { AnimationMeta } from '@linear-anim/runtime';
import { AnimationPoster } from '../gallery/AnimationPoster';
import { FitBox } from './FitBox';
import { usePreview } from './PreviewProvider';
import { cn } from '../ui/cn';
import { PanelBoundary } from '../ui/PanelBoundary';
import { FOCUS_RING } from '../ui/primitives';

const posterOnly = () => null;

/**
 * A compact, *runnable* preview for the Details header. The poster art sits as a
 * backdrop; on top we play the live animation through the shared player, so the
 * animation can be run right here in the sidebar — in sync with the Preview panel
 * (pause here pauses there). Falls back to the static poster while it loads or
 * when the selection hasn't caught up to this card.
 */
export function MiniStage({ meta, className }: { meta: AnimationMeta; className?: string }) {
  const { id, plugin, frame, frames, player, loading, inputIdx, previewNonce } = usePreview();
  const View = plugin?.View;
  const isLive = id === meta.id && !!View && !!frame && !loading;
  const total = frames.length;
  const canPlay = isLive && !plugin?.meta.static && total > 1;
  const atEnd = player.index >= total - 1;
  const progress = total > 1 ? (player.index / (total - 1)) * 100 : 0;

  return (
    <div className={cn('group relative overflow-hidden', className)}>
      <AnimationPoster meta={meta} clean className="absolute inset-0 h-full w-full" />

      {isLive && frame && View && (
        <PanelBoundary
          what="the details preview"
          resetKeys={[meta.id, inputIdx, previewNonce]}
          fallback={posterOnly}
        >
          <FitBox key={meta.id} className="absolute inset-0 p-3">
            <div className="animate-fade-in motion-reduce:animate-none">
              <View
                frame={frame}
                previousFrame={player.index > 0 ? (frames[player.index - 1] ?? null) : null}
              />
            </div>
          </FitBox>
        </PanelBoundary>
      )}

      {canPlay && (
        <>
          <button
            type="button"
            onClick={player.togglePlay}
            aria-label={atEnd ? 'Replay' : player.isPlaying ? 'Pause' : 'Play'}
            title={atEnd ? 'Replay' : player.isPlaying ? 'Pause' : 'Play'}
            className={cn(
              'group/play absolute inset-0 grid place-items-center transition-colors hover:bg-black/10 focus-visible:z-10 focus-visible:ring-inset',
              FOCUS_RING,
            )}
          >
            <span
              className={cn(
                'grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white shadow-lg backdrop-blur-sm transition-opacity',
                player.isPlaying
                  ? 'opacity-0 group-hover:opacity-100 group-focus-visible/play:opacity-100'
                  : 'opacity-100',
              )}
            >
              {atEnd ? (
                <RotateCcw className="h-5 w-5" aria-hidden />
              ) : player.isPlaying ? (
                <Pause className="h-5 w-5" aria-hidden />
              ) : (
                <Play className="h-5 w-5 translate-x-0.5" aria-hidden />
              )}
            </span>
          </button>

          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/25">
            <div
              className="h-full bg-accent transition-[width] duration-150 motion-reduce:transition-none"
              style={{ width: `${progress}%` }}
            />
          </div>
        </>
      )}
    </div>
  );
}
