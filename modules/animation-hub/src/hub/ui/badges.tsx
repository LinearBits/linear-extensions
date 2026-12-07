import type { ReactNode } from 'react';
import { tierMeta } from '../model/tierMeta';
import { cn } from './cn';
import { FOCUS_RING } from './primitives';

/** Hued tier chip shared by cards, list rows and the details panel. */
export function TierBadge({ tier, className }: { tier: string | undefined; className?: string }) {
  const meta = tierMeta(tier);
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium',
        className,
      )}
      style={{
        color: `rgb(${meta.rgb})`,
        borderColor: `rgb(${meta.rgb} / 0.4)`,
        background: `rgb(${meta.rgb} / 0.12)`,
      }}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {meta.label}
    </span>
  );
}

/** A tag pill that adds or removes the tag filter. */
export function TagToggle({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cn(
        'rounded-md border px-1.5 py-px text-[10px] transition-colors',
        FOCUS_RING,
        active
          ? 'border-accent/50 bg-accent/15 text-accent'
          : 'border-edge text-ink3 hover:border-edge2 hover:text-ink2',
      )}
    >
      {children}
    </button>
  );
}
