import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cn } from '../ui/cn';

/**
 * Centers its child and, only when the child's natural size overflows the
 * container, scales it down to fit (never enlarges). The inner box is sized to
 * its content (so intrinsically-sized Views — an SVG with height=260, a row of
 * boxes — measure correctly), and we read `offsetWidth/Height`, which is the
 * untransformed layout size, so the scale we write can never feed back into the
 * measurement. Scale is written straight to the DOM (never React state) so
 * re-fitting can't trigger a render loop.
 */
export function FitBox({ children, className }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const apply = () => {
      const ow = o.clientWidth;
      const oh = o.clientHeight;
      const iw = i.offsetWidth;
      const ih = i.offsetHeight;
      if (!iw || !ih || !ow || !oh) return;
      const s = Math.min(ow / iw, oh / ih, 1);
      i.style.transform = `scale(${s > 0 && Number.isFinite(s) ? s : 1})`;
    };
    apply();
    if (typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        apply();
      });
    });
    ro.observe(o);
    ro.observe(i);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={outer}
      className={cn(
        'relative flex h-full w-full items-center justify-center overflow-hidden',
        className,
      )}
    >
      <div ref={inner} className="shrink-0" style={{ transformOrigin: 'center center' }}>
        {children}
      </div>
    </div>
  );
}
