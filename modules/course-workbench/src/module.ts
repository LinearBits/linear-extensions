import { Compass, Cpu } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

const COURSE_WORKBENCH_FLAG = 'ext_course_workbench_enabled';

export default defineModule({
  id: 'course-workbench',
  suite: 'kernel',
  title: 'Course Workbench',
  description:
    'Study kits from every installed course pack: interactive tools, spaced-repetition flashcards, a glossary, and a cheatsheet.',
  icon: Cpu,
  category: 'Learning',
  order: 76,
  scope: 'both',
  backendModules: [],
  requires: ['learn'],
  featureFlag: COURSE_WORKBENCH_FLAG,
  featureFlags: [
    {
      key: COURSE_WORKBENCH_FLAG,
      label: 'Course Workbench',
      description:
        'Enable the course pack study kits across Studio drawers, Canvas panels, and /erp/course-workbench.',
      defaultOn: true,
      group: 'external',
    },
  ],
  pages: [
    {
      path: '',
      title: 'Course Workbench',
      icon: Cpu,
      featureFlag: COURSE_WORKBENCH_FLAG,
      load: () => import('./WorkbenchView'),
    },
  ],
  commands: [
    {
      id: 'ext-course-workbench-open',
      title: 'Open Course Workbench',
      subtitle: 'Course tools, flashcards, glossary, and cheatsheets',
      keywords: [
        'workbench',
        'toolkit',
        'decision tree',
        'calculator',
        'flashcards',
        'spaced repetition',
        'glossary',
        'cheatsheet',
        'encyclopedia',
      ],
      icon: Compass,
      featureFlag: COURSE_WORKBENCH_FLAG,
      run: (host) => host.navigate('/erp/course-workbench'),
    },
  ],
  studioActions: [
    {
      id: 'ext-course-workbench-studio',
      label: 'Workbench',
      surfaces: ['problem', 'lesson'],
      icon: Cpu,
      featureFlag: COURSE_WORKBENCH_FLAG,
      load: () => import('./WorkbenchView'),
    },
  ],
  panels: [
    {
      id: 'ext-course-workbench-panel',
      title: 'Course Workbench',
      category: 'Practice',
      modes: ['learn'],
      icon: Cpu,
      size: { w: 460, estH: 420 },
      tier: 'standard',
      featureFlag: COURSE_WORKBENCH_FLAG,
      loadBody: () => import('./WorkbenchView'),
    },
  ],
});
