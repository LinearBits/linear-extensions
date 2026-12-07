import { BookMarked, NotebookPen } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';
import { STUDY_JOURNAL_FLAG } from './flag';
import { searchCachedEntries } from './journalClient';

export default defineModule({
  id: 'study-journal',
  suite: 'kernel',
  title: 'Study Journal',
  description:
    'Capture personal invariant notes and problem takeaways synced across Studio and Search.',
  icon: BookMarked,
  category: 'Learning',
  order: 75,
  scope: 'both',
  backendModules: [],
  backendApiModule: 'study-journal',
  requires: ['learn'],
  featureFlag: STUDY_JOURNAL_FLAG,
  featureFlags: [
    {
      key: STUDY_JOURNAL_FLAG,
      label: 'Study Journal',
      description: 'Enable the full-stack Study Journal module across Studio, Search, and Nav.',
      defaultOn: false,
      group: 'external',
    },
  ],
  pages: [
    {
      path: '',
      title: 'Study Journal',
      icon: BookMarked,
      featureFlag: STUDY_JOURNAL_FLAG,
      load: () => import('./HomePage'),
    },
  ],
  commands: [
    {
      id: 'ext-study-journal-open',
      title: 'Open Study Journal',
      subtitle: 'Review saved invariants and takeaways',
      keywords: ['journal', 'notes', 'invariant', 'takeaway', 'reflection'],
      icon: BookMarked,
      featureFlag: STUDY_JOURNAL_FLAG,
      run: (host) => host.navigate('/erp/study-journal'),
    },
  ],
  searchProviders: [
    {
      id: 'ext-study-journal-search',
      label: 'Study Journal',
      featureFlag: STUDY_JOURNAL_FLAG,
      search: (query, host) =>
        searchCachedEntries(host, query)
          .slice(0, 5)
          .map((entry) => ({
            id: `ext-study-journal-entry-${entry.itemId}`,
            title: `Journal: ${entry.itemId}`,
            subtitle: entry.takeaway.slice(0, 48),
            path: `/erp/study-journal?item=${encodeURIComponent(entry.itemId)}`,
          })),
    },
  ],
  studioActions: [
    {
      id: 'ext-study-journal-studio',
      label: 'Journal',
      surfaces: ['problem', 'lesson'],
      icon: NotebookPen,
      featureFlag: STUDY_JOURNAL_FLAG,
      load: () => import('./StudioJournalDrawer'),
    },
  ],
  shortcuts: [
    {
      id: 'ext-study-journal-hotkey',
      keys: 'Alt+Shift+J',
      description: 'Open Study Journal',
      featureFlag: STUDY_JOURNAL_FLAG,
      run: (host) => host.navigate('/erp/study-journal'),
    },
  ],
  panels: [
    {
      id: 'ext-study-journal-panel',
      title: 'Study Journal',
      category: 'Practice',
      modes: ['learn'],
      icon: NotebookPen,
      size: { w: 420, estH: 300 },
      tier: 'standard',
      featureFlag: STUDY_JOURNAL_FLAG,
      loadBody: () => import('./Panel'),
    },
  ],
  settingsTabs: [
    {
      id: 'ext-study-journal-settings',
      label: 'Study Journal',
      featureFlag: STUDY_JOURNAL_FLAG,
      load: () => import('./SettingsTab'),
    },
  ],
  adminModules: [
    {
      id: 'ext-study-journal-admin',
      title: 'Study Journal Ops',
      eyebrow: 'Platform module',
      description:
        'Live Study Journal /api/ext/study-journal/* health probe and GDPR table status.',
      capabilities: ['Health probe', 'GDPR table coverage'],
      group: 'Platform',
      path: 'ext-study-journal-ops',
      icon: BookMarked,
      accent: '#38bdf8',
      load: () => import('./AdminPanel'),
    },
  ],
  hooks: [
    {
      id: 'ext-study-journal-events',
      featureFlag: STUDY_JOURNAL_FLAG,
      on: {
        'problem.opened': ({ problemId }, host) => {
          host.state.setLocal('lastOpenedItem', problemId);
        },
        'problem.solved': ({ problemId }, host) => {
          host.state.setLocal('lastSolvedItem', problemId);
          if (host.state.getLocal<boolean>('notifyOnSolve', false)) {
            host.notify(`Capture your ${problemId} invariant in Study Journal.`, 'info');
          }
        },
        'lesson.completed': ({ lessonId }, host) => {
          host.state.setLocal('lastCompletedLesson', lessonId);
        },
      },
    },
  ],
});
