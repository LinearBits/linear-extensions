import { Loader2 } from 'lucide-react';
import { useHub } from '../model/HubProvider';
import { formatCount } from '../model/format';
import { Dot, Kbd } from '../ui/primitives';
import type { ServerStatus } from '../model/types';

const SERVER_LABEL: Record<ServerStatus, string> = {
  online: 'Save-server online',
  offline: 'Offline · bundled manifest',
  error: 'Auth / authoring error',
  unknown: 'Connecting…',
};

const SERVER_TONE: Record<ServerStatus, 'good' | 'warn' | 'ink3'> = {
  online: 'good',
  offline: 'warn',
  error: 'warn',
  unknown: 'ink3',
};

export function BottomBar() {
  const { serverStatus, status, visible, animations, selectedId, dirty, loading, building } =
    useHub();

  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-edge bg-panel px-3 text-[11px] text-ink3 sm:px-4">
      {building ? (
        <span className="flex shrink-0 items-center gap-1.5 text-accent">
          <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden />
          Rebuilding…
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5">
          <Dot tone={SERVER_TONE[serverStatus]} pulse={loading} />
          {SERVER_LABEL[serverStatus]}
        </span>
      )}
      <span className="min-w-0 truncate text-ink2" aria-live="polite">
        {status}
      </span>

      <div className="ms-auto flex shrink-0 items-center gap-3">
        {selectedId && (
          <span className="hidden items-center gap-1 font-mono text-ink3 md:flex">
            {selectedId}
            {dirty && (
              <span className="text-warn" title="Unsaved changes">
                ●
              </span>
            )}
          </span>
        )}
        <span className="font-mono tabular-nums" title="Shown / total animations">
          {formatCount(visible.length)} / {formatCount(animations.length)}
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <Kbd>⌘K</Kbd> palette
        </span>
      </div>
    </footer>
  );
}
