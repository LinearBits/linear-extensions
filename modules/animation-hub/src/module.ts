import { Film } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

/**
 * Animation Hub: operator studio for authoring, inspecting, and exporting
 * interactive algorithm animations backed by `@linear-anim/*`.
 */
export default defineModule({
  id: 'animation-hub',
  suite: 'kernel',
  title: 'Animation Hub',
  description:
    'Author, preview, and record interactive algorithm and systems animations across LinearBits.',
  icon: Film,
  category: 'Learning',
  order: 82,
  scope: 'personal',
  backendModules: [],
  requires: ['learn'],
  commands: [
    {
      id: 'learning-animation-hub-open',
      title: 'Open Animation Hub',
      subtitle: 'Inspect, preview, and record interactive animations',
      keywords: ['animation', 'hub', 'studio', 'frames', 'visualizer'],
      icon: Film,
      run: (host) => host.navigate('/animation-hub'),
    },
  ],
});
