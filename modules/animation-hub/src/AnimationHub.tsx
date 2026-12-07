import { memo } from 'react';
import './hub/panels';
import {
  HubHostProvider,
  type HubCrashHandler,
  type HubLocationAdapter,
  type HubStaleChunkHandler,
} from './hub/host/hostBridge';
import { DockProvider } from './hub/dock/DockProvider';
import { HubShell } from './hub/chrome/HubShell';
import { HubProvider } from './hub/model/HubProvider';
import { ThemeProvider } from './hub/model/useTheme';
import { PreviewProvider } from './hub/preview/PreviewProvider';

export type { HubCrashContextInfo, HubCrashHandler, HubLocationAdapter, HubStaleChunkHandler } from './hub/host/hostBridge';

export interface AnimationHubProps {
  readonly location?: HubLocationAdapter | undefined;
  readonly onCrash?: HubCrashHandler | undefined;
  readonly onStaleChunkError?: HubStaleChunkHandler | undefined;
}

/**
 * Gallery, preview, editor, and dock for animation packages. Learn owns the
 * route. Memoised: the Hub writes its filters to the address on each
 * keystroke, and the route re-render that follows must not redraw the Hub.
 */
export const AnimationHub = memo(function AnimationHub({
  location,
  onCrash,
  onStaleChunkError,
}: AnimationHubProps = {}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <h1 className="sr-only">Animation Hub</h1>
      <HubHostProvider
        location={location}
        onCrash={onCrash}
        onStaleChunkError={onStaleChunkError}
      >
        <ThemeProvider>
          <DockProvider>
            <HubProvider>
              <PreviewProvider>
                <HubShell />
              </PreviewProvider>
            </HubProvider>
          </DockProvider>
        </ThemeProvider>
      </HubHostProvider>
    </div>
  );
});
