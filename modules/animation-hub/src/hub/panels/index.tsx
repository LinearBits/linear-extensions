import { Suspense, lazy, type ReactNode } from 'react';
import { LayoutGrid, FileCode2, Film, Info, Bug, Network, Terminal } from 'lucide-react';
import { registerPanel } from './registry';
import { GalleryPanel } from './GalleryPanel';
import { DetailsPanel } from './DetailsPanel';
import { InspectorPanel } from './InspectorPanel';
import { ConsolePanel } from './ConsolePanel';
import { PreviewStage } from '../preview/PreviewStage';
import { Spinner } from '../ui/primitives';

const EditorPanel = lazy(() => import('./EditorPanel').then((m) => ({ default: m.EditorPanel })));
const MapPanel = lazy(() => import('../map/MapPanel').then((m) => ({ default: m.MapPanel })));

function LazyPanel({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <Spinner label="Loading panel…" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

/**
 * Registers the built-in panels. Import this module once (App does) and every
 * panel becomes dockable, command-palette-addressable, and re-openable. New
 * tools slot in with a single registerPanel() call — nothing else to touch.
 *
 * Editor (CodeMirror) and Map (React Flow) are lazy so they stay out of the
 * initial hub chunk until the user opens those panels.
 */
registerPanel({
  id: 'gallery',
  title: 'Gallery',
  icon: LayoutGrid,
  description: 'Browse animations as cards',
  render: () => <GalleryPanel />,
});
registerPanel({
  id: 'preview',
  title: 'Preview',
  icon: Film,
  description: 'Play the selected animation',
  render: () => <PreviewStage />,
});
registerPanel({
  id: 'editor',
  title: 'Editor',
  icon: FileCode2,
  description: 'Edit plugin source',
  render: () => (
    <LazyPanel>
      <EditorPanel />
    </LazyPanel>
  ),
});
registerPanel({
  id: 'details',
  title: 'Details',
  icon: Info,
  description: 'Metadata & tags',
  render: () => <DetailsPanel />,
});
registerPanel({
  id: 'inspector',
  title: 'Inspector',
  icon: Bug,
  description: 'Current frame state',
  render: () => <InspectorPanel />,
});
registerPanel({
  id: 'console',
  title: 'Activity',
  icon: Terminal,
  description: 'Save / build log',
  render: () => <ConsolePanel />,
});
registerPanel({
  id: 'map',
  title: 'Map',
  icon: Network,
  description: 'Spatial cluster view',
  render: () => (
    <LazyPanel>
      <MapPanel />
    </LazyPanel>
  ),
});
