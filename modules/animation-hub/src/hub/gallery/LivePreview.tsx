import { useEffect, useMemo, useRef, useState } from 'react';
import type { Frame, ProblemPlugin } from '@linear-anim/runtime/core/types';
import { recordBoundedFrames } from '@linear-anim/runtime/core/recordFrames';
import { usePreviewSelection } from '../preview/PreviewProvider';
import { PanelBoundary } from '../ui/PanelBoundary';

const posterOnly = () => null;

/**
 * Reuses the selected preview's first frame. Other thumbnails load on-screen
 * and idle, then render their first frame statically. Fails silent, a view
 * that throws included, so the generated poster shows through.
 */
export function LivePreview({ id, className }: { id: string; className?: string }) {
  const preview = usePreviewSelection();
  const previewNonce = preview.previewNonce ?? 0;
  const sharedPlugin = preview.id === id && preview.plugin?.meta.id === id ? preview.plugin : null;
  const deferToProvider = preview.id === id && (preview.loading || sharedPlugin !== null);
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [idle, setIdle] = useState(false);
  const [plugin, setPlugin] = useState<ProblemPlugin | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '150px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Defer heavy record() until the browser is idle so scroll stays smooth.
  useEffect(() => {
    if (!visible) return;
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      }
    ).requestIdleCallback;
    if (typeof ric === 'function') {
      const handle = ric(() => setIdle(true), { timeout: 400 });
      return () =>
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(
          handle,
        );
    }
    const t = window.setTimeout(() => setIdle(true), 80);
    return () => window.clearTimeout(t);
  }, [visible]);

  useEffect(() => {
    if (!idle || deferToProvider) {
      setPlugin(null);
      return;
    }
    let cancelled = false;
    setFailed(false);
    setPlugin(null);
    void import('@linear-anim/animations')
      .then(({ loadAnimation }) => loadAnimation(id))
      .then((p) => {
        if (cancelled) return;
        if (p) setPlugin(p);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [idle, id, deferToProvider, previewNonce]);

  const frame = useMemo<Frame | null>(() => {
    if (sharedPlugin) return preview.frames[0] ?? null;
    if (!plugin) return null;
    try {
      const input = plugin.inputs[0];
      if (!input) return null;
      const frames = recordBoundedFrames(plugin, input.value);
      return frames[0] ?? null;
    } catch {
      return null;
    }
  }, [sharedPlugin, preview.frames, plugin]);

  const View = sharedPlugin?.View ?? plugin?.View;
  const renderedFrame = useMemo(
    () => (View && frame ? <View frame={frame} /> : null),
    [View, frame],
  );

  return (
    <div ref={ref} className={className}>
      {(sharedPlugin || !failed) && renderedFrame && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 scale-[0.58]">
            <PanelBoundary
              what="a card preview"
              resetKeys={[id, previewNonce]}
              fallback={posterOnly}
            >
              {renderedFrame}
            </PanelBoundary>
          </div>
        </div>
      )}
    </div>
  );
}
