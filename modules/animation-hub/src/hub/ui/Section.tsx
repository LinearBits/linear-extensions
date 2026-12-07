import { useId, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useHubPref } from '../model/useHubPref';
import { formatCount } from '../model/format';
import { cn } from './cn';
import { FOCUS_RING } from './primitives';

const HEADING = 'text-[10px] font-semibold uppercase tracking-wide text-ink3';

interface SectionProps {
  title: string;
  icon?: LucideIcon;
  count?: number;
  /** Makes the heading a disclosure whose open state is remembered under this key. */
  prefKey?: string;
  /** What is set inside (an active filter), shown on the heading while the section is folded. */
  marker?: string | undefined;
  children: ReactNode;
  className?: string;
}

function SectionLabel({
  title,
  icon: Icon,
  count,
}: {
  title: string;
  icon: LucideIcon | undefined;
  count: number | undefined;
}) {
  return (
    <>
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden />}
      <span className="truncate">{title}</span>
      {count !== undefined && (
        <span className="font-mono font-normal tabular-nums tracking-normal">
          {formatCount(count)}
        </span>
      )}
    </>
  );
}

function FoldableSection({
  prefKey,
  title,
  icon,
  count,
  marker,
  children,
  className,
}: SectionProps & { prefKey: string }) {
  const bodyId = useId();
  const [collapsed, setCollapsed] = useHubPref(`section.${prefKey}.collapsed`, false);
  return (
    <section className={className}>
      <h3 className="mb-2 flex min-h-5 items-center gap-2 px-1">
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            HEADING,
            FOCUS_RING,
            'flex min-w-0 flex-1 items-center gap-1.5 rounded text-start transition-colors hover:text-ink2',
          )}
        >
          <SectionLabel title={title} icon={icon} count={count} />
          {collapsed && marker && (
            <span className="min-w-0 truncate rounded-md bg-accent/15 px-1.5 py-px font-medium normal-case tracking-normal text-accent">
              {marker}
            </span>
          )}
          <ChevronDown
            className={cn(
              'ms-auto h-3 w-3 shrink-0 transition-transform motion-reduce:transition-none',
              collapsed && '-rotate-90 rtl:rotate-90',
            )}
            aria-hidden
          />
        </button>
      </h3>
      <div id={bodyId} hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}

/** A titled group inside a Hub panel; foldable and remembered when given a `prefKey`. */
export function HubSection(props: SectionProps) {
  const { prefKey, title, icon, count, children, className } = props;
  if (prefKey !== undefined) return <FoldableSection {...props} prefKey={prefKey} />;
  return (
    <section className={className}>
      <div className="mb-2 flex min-h-5 items-center gap-2 px-1">
        <h3 className={cn(HEADING, 'flex min-w-0 flex-1 items-center gap-1.5')}>
          <SectionLabel title={title} icon={icon} count={count} />
        </h3>
      </div>
      {children}
    </section>
  );
}
