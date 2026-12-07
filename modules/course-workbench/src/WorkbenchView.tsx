import { useId, useState } from 'react';
import { Cpu, Map as MapIcon } from 'lucide-react';
import {
  usePlatformContext,
  usePlatformHost,
  type CourseStudyKitInfo,
  type PlatformContext,
} from '@linearbits/sdk';
import {
  Button,
  Card,
  cn,
  EmptyState,
  Select,
  tabPanelProps,
  Tabs,
  useModuleScreen,
} from '@linearbits/sdk/ui';
import { CheatsheetView } from './CheatsheetView';
import { FlashcardsView } from './FlashcardsView';
import { GlossaryView } from './GlossaryView';
import { PANEL_PAD, SECTION_GAP, Toolbar, usePref } from './layout';
import { StudyBoundary } from './studyUi';
import { ToolkitView } from './ToolkitView';

type WorkbenchTab = 'tools' | 'flashcards' | 'glossary' | 'cheatsheet';

const TABS: readonly {
  readonly id: WorkbenchTab;
  readonly label: string;
  /** What the tab shows, for "Could not show the glossary." */
  readonly what: string;
}[] = [
  { id: 'tools', label: 'Tools', what: 'the toolkit' },
  { id: 'flashcards', label: 'Flashcards', what: 'the flashcards' },
  { id: 'glossary', label: 'Glossary', what: 'the glossary' },
  { id: 'cheatsheet', label: 'Cheatsheet', what: 'the cheatsheet' },
];

const TAB_IDS = TABS.map((item) => item.id);

const LAST_KIT_KEY = 'last-kit';
const LAST_TAB_KEY = 'last-tab';

/** The kit for where the learner is: the open course or category, then the editor language. */
function contextKit(
  kits: readonly CourseStudyKitInfo[],
  { courseId, language }: PlatformContext,
): CourseStudyKitInfo | undefined {
  const byCourse =
    courseId === null
      ? undefined
      : kits.find((kit) => kit.id === courseId || kit.categoryIds?.includes(courseId));
  return (
    byCourse ?? (language === null ? undefined : kits.find((kit) => kit.language === language))
  );
}

export default function WorkbenchView() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const { kits } = host.courseStudy;
  const [kitId, setKitId] = useState(() => {
    const remembered = host.state.getLocal<string>(LAST_KIT_KEY, '');
    const preferred =
      contextKit(kits, context) ?? kits.find((kit) => kit.id === remembered) ?? kits[0];
    return preferred?.id ?? '';
  });
  const [tab, setTab] = usePref<WorkbenchTab>(LAST_TAB_KEY, 'tools', TAB_IDS);
  const tabsId = useId();
  const onModulePage = useModuleScreen() !== null;
  const kit = kits.find((candidate) => candidate.id === kitId) ?? kits[0];
  const current = TABS.find((item) => item.id === tab) ?? TABS[0];

  if (!kit) {
    return (
      <EmptyState
        icon={<Cpu />}
        title="No course study kits installed"
        hint="Course packs that export ./toolkit, ./flashcards, ./glossary and ./cheatsheet appear here."
      />
    );
  }

  return (
    <div
      className={cn(
        '@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain p-[var(--hpad,0.75rem)]',
        SECTION_GAP,
      )}
    >
      <Card
        className={PANEL_PAD}
        title="Course Workbench"
        headingLevel={onModulePage ? 1 : 3}
        subtitle="Interactive tools, spaced-repetition flashcards, a glossary and a cheatsheet from each installed course."
        actions={
          <Button
            size="xs"
            variant="quiet"
            data-print="hide"
            onClick={() => host.navigate(kit.path)}
          >
            <MapIcon className="size-3.5" aria-hidden />
            Course map
          </Button>
        }
      >
        <Toolbar
          label="Workbench view"
          start={
            <>
              <div className="w-full @md:w-64">
                <Select
                  label="Course"
                  value={kit.id}
                  options={kits.map((candidate) => ({
                    value: candidate.id,
                    label: candidate.title,
                  }))}
                  onChange={(event) => {
                    setKitId(event.target.value);
                    host.state.setLocal(LAST_KIT_KEY, event.target.value);
                  }}
                />
              </div>
              <div data-print="hide">
                <Tabs
                  idPrefix={tabsId}
                  aria-label="Workbench views"
                  items={TABS}
                  value={tab}
                  onChange={setTab}
                />
              </div>
            </>
          }
        />
      </Card>
      <div {...tabPanelProps(tabsId, tab)}>
        <StudyBoundary what={current?.what ?? 'this tab'} resetKey={`${kit.id}:${tab}`}>
          {tab === 'tools' ? <ToolkitView key={kit.id} kitId={kit.id} /> : null}
          {tab === 'flashcards' ? <FlashcardsView key={kit.id} kit={kit} /> : null}
          {tab === 'glossary' ? <GlossaryView key={kit.id} kitId={kit.id} /> : null}
          {tab === 'cheatsheet' ? <CheatsheetView key={kit.id} kitId={kit.id} /> : null}
        </StudyBoundary>
      </div>
    </div>
  );
}
