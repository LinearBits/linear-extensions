import { useMemo } from 'react';
import type { AnimationMeta } from '@linear-anim/runtime';
import { posterFor } from './posterArt';
import { Motif } from './motifs';
import { LivePreview } from './LivePreview';
import { cn } from '../ui/cn';

/**
 * The "photo" of a card. A deterministic mesh-gradient + abstract motif that is
 * always instantly available; when `live` is set (hover / selection) it overlays
 * the real first frame of the animation on top.
 */
export function AnimationPoster({
  meta,
  live = false,
  clean = false,
  className,
}: {
  meta: AnimationMeta;
  /** Show the running animation frame on top of the clean surface. */
  live?: boolean;
  /** Force the plain surface with no live overlay (a caller draws its own View). */
  clean?: boolean;
  className?: string;
}) {
  const poster = useMemo(() => posterFor(meta), [meta]);
  // When an animation is actually showing, drop the decorative mesh + motif so
  // the art never competes with the visualization — just a plain panel behind it.
  const bare = live || clean;

  return (
    <div
      className={cn('relative overflow-hidden', bare && 'bg-panel', className)}
      style={bare ? undefined : { background: poster.background }}
    >
      {!bare && (
        <>
          {/* motif art */}
          <Motif
            kind={poster.motif}
            seed={poster.seed}
            className="absolute inset-0 h-full w-full p-4 text-white/25 transition-opacity duration-300 group-hover:text-white/35"
          />
          {/* sheen + vignette for depth */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/5 via-transparent to-black/30" />
          <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 [background:radial-gradient(120%_80%_at_50%_-10%,rgba(255,255,255,0.12),transparent_60%)]" />
        </>
      )}

      {/* live first-frame overlay */}
      {live && <LivePreview id={meta.id} className="absolute inset-0" />}
    </div>
  );
}
