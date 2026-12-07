/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  PlatformHostProvider,
  validateModule,
  type CourseStudyCheatsheet,
  type CourseStudyEncyclopediaCard,
  type CourseStudyFlashcard,
  type CourseStudyGlossaryTerm,
  type CourseStudyToolkit,
  type ModuleStateStore,
  type PlatformHost,
} from '@linearbits/sdk';
import {
  createPlatformTestWrapper,
  createTestPlatformHost,
  type TestCourseStudyKit,
  type TestPlatformHostOptions,
} from '@linearbits/sdk/testing';
import { ModuleScreenScope } from '@linearbits/sdk/ui';
import { Cpu } from 'lucide-react';
import mod from './module';
import WorkbenchView from './WorkbenchView';
import { serializeLog } from './spacedRepetition';

const NOW = Date.UTC(2026, 10, 30, 12);
const TODAY = Math.floor(NOW / 86_400_000);

const goToolkit: CourseStudyToolkit = {
  schema: 1,
  courseId: 'golang-tiny',
  title: 'Go Runtime & Idiom Workbench',
  subtitle: 'Go tools.',
  decisionTree: {
    id: 'go-tree',
    title: 'Pick a Go idiom',
    summary: 'Walk the constraints.',
    rootId: 'root',
    nodes: {
      root: {
        prompt: 'Do you append to a shared slice?',
        options: [
          { label: 'Yes', nextId: 'shared' },
          { label: 'No', result: { title: 'Plain append', recommendation: 'Append freely.' } },
        ],
      },
      shared: {
        prompt: 'Must the caller keep its view?',
        context: 'Spare capacity aliases.',
        options: [
          {
            label: 'Yes, keep it',
            result: {
              title: 'Full-slice expression',
              recommendation: 'Cap the view with `s[:n:n]`.',
              complexity: 'O(1)',
              snippet: 'view := s[:n:n]',
              itemIds: ['go-tiny-full-slice-capacity'],
            },
          },
        ],
      },
    },
  },
  calculators: [
    {
      id: 'growth',
      title: 'Slice growth',
      summary: 'Watch append reallocate.',
      preset: 'go-slice-growth',
      inputs: [
        {
          id: 'appends',
          label: 'Appends',
          kind: 'range',
          min: 1,
          max: 64,
          step: 1,
          defaultValue: 20,
        },
        { id: 'initialCap', label: 'Initial capacity', kind: 'number', min: 0, defaultValue: 0 },
      ],
      notes: ['Growth doubles below 1024 elements.'],
    },
  ],
  comparisonMatrices: [
    {
      id: 'lookups',
      title: 'Lookup structures',
      summary: 'Compare lookups.',
      columns: ['Lookup', 'Order'],
      rows: [
        {
          name: 'map[K]V',
          category: 'Hash',
          values: ['O(1) average', 'Random'],
          takeaway: 'Sort keys before printing.',
          itemId: 'go-tiny-deterministic-map-keys',
        },
      ],
    },
  ],
  idiomTranslators: [
    {
      id: 'idioms',
      title: 'Habits to Go idioms',
      summary: 'Translate habits.',
      beforeLabel: 'Habit',
      afterLabel: 'Go idiom',
      pairs: [
        {
          id: 'builder',
          title: 'Build strings',
          category: 'Strings',
          beforeCode: 's += part',
          afterCode: 'var b strings.Builder',
          whyItMatters: 'Avoids quadratic copies.',
          metric: '1 allocation',
        },
      ],
    },
  ],
  memoryInspectors: [
    {
      id: 'headers',
      title: 'Slice headers',
      summary: 'See headers and arrays.',
      scenarios: [
        {
          id: 'alias',
          title: 'Aliasing',
          code: 'b := a[:2]',
          steps: [
            {
              label: 'Reslice',
              explanation: 'b shares the array.',
              stack: [{ name: 'a', value: 'len=3 cap=3', targetId: 'arr' }],
              heap: [{ id: 'arr', kind: 'array', fields: [{ label: '[0]', value: '1' }] }],
            },
            {
              label: 'Append',
              explanation: 'append writes into the spare slot.',
              stack: [],
              heap: [],
              output: '[1 2 9]',
            },
          ],
        },
      ],
    },
  ],
  refactorClinics: [
    {
      id: 'clinic',
      title: 'Bug hunt',
      summary: 'Fix the bug.',
      drills: [
        {
          id: 'defer',
          title: 'Deferred argument',
          category: 'Defer',
          buggyCode: 'defer fmt.Println(x)',
          symptom: 'Prints the old value.',
          prompt: 'Why does it print the old value?',
          choices: [
            { label: 'The defer runs first', feedback: 'Defers run last.' },
            {
              label: 'Arguments are evaluated at the defer',
              correct: true,
              fixedCode: 'defer func() { fmt.Println(x) }()',
              feedback: 'Wrap the call in a closure.',
            },
          ],
        },
      ],
    },
  ],
  referenceDecks: [
    {
      id: 'reference',
      title: 'Go reference',
      summary: 'Core shapes.',
      cards: [
        {
          id: 'card-builder',
          category: 'Strings',
          title: 'strings.Builder',
          signature: 'func (b *Builder) WriteString(s string)',
          rules: ['Call `Grow` first.'],
          gotcha: 'Never copy a Builder.',
        },
      ],
    },
  ],
  realWorldScenarios: [
    {
      id: 'logs',
      title: 'Log shipper',
      system: 'Vector',
      domain: 'Observability',
      problem: 'Batches grow.',
      courseConcept: 'Slice growth',
      architectureMove: 'Pre-size buffers.',
      metrics: ['40% less GC'],
    },
  ],
};

const flashcards: readonly CourseStudyFlashcard[] = [
  {
    id: 'fc-defer',
    category: 'Definition',
    topicId: 'defer',
    topicTitle: 'Defer',
    front: 'When are defer arguments evaluated?',
    back: 'When the defer statement runs.',
    hint: 'Not at return.',
  },
  {
    id: 'fc-builder',
    category: 'Code Anatomy',
    topicId: 'strings',
    topicTitle: 'Strings',
    front: 'How do you build a string in a loop?',
    back: 'With a strings.Builder.',
  },
];

const glossary: readonly CourseStudyGlossaryTerm[] = [
  {
    id: 'goroutine',
    term: 'GOROUTINE',
    summary: 'A function running concurrently.',
    examples: ['go work()'],
    lessonId: 'go-tiny-goroutines',
    lessonTitle: 'Goroutines',
    topicId: 'concurrency',
    topicTitle: 'Concurrency',
  },
  {
    id: 'builder',
    term: 'BUILDER',
    summary: 'Grows one byte buffer.',
    examples: [],
    lessonId: 'go-tiny-strings-builder',
    lessonTitle: 'Strings',
    topicId: 'strings',
    topicTitle: 'Strings',
  },
];

const cheatsheet: CourseStudyCheatsheet = {
  courseId: 'golang-tiny',
  courseTitle: 'Go (Micro)',
  sections: [
    {
      topicId: 'defer',
      topicTitle: 'Defer',
      summary: 'Run cleanup last.',
      definitions: [glossary[0]!],
      rules: [{ text: 'Defer arguments are evaluated immediately.', lessonTitle: 'Defer' }],
    },
    {
      topicId: 'strings',
      topicTitle: 'Strings',
      summary: 'Build text.',
      definitions: [],
      rules: [{ text: 'Use a Builder in loops.', lessonTitle: 'Strings' }],
    },
  ],
  referenceDecks: goToolkit.referenceDecks,
};

const encyclopediaDeck: readonly CourseStudyEncyclopediaCard[] = [
  {
    id: 'go--term-0',
    entryId: 'go',
    entryName: 'Go',
    categoryId: 'language',
    cardType: 'term',
    front: '[Go] What is a goroutine?',
    back: 'A lightweight thread managed by the runtime.',
    tags: ['go'],
    path: '/learn/tech/go',
  },
];

const studyKits: readonly TestCourseStudyKit[] = [
  {
    id: 'algorithms',
    title: 'Algorithms',
    categoryIds: ['graphs', 'sliding-window'],
    toolkit: { ...goToolkit, courseId: 'algorithms', title: 'Algorithm Pattern Workbench' },
  },
  {
    id: 'golang-tiny',
    title: 'Go (Micro)',
    categoryIds: ['go-arrays-slices'],
    language: 'go',
    toolkit: goToolkit,
    flashcards,
    glossary,
    cheatsheet,
  },
  { id: 'design', title: 'Design' },
  { id: 'data-structures', title: 'Data Structures', categoryIds: ['arrays', 'heaps'] },
];

function renderWorkbench(options: TestPlatformHostOptions = {}) {
  const harness = createTestPlatformHost({
    moduleId: 'course-workbench',
    context: { courseId: 'golang-tiny' },
    studyKits,
    encyclopediaDeck,
    encyclopediaEntries: [
      { id: 'go', name: 'Go', aliases: ['golang', 'goroutine'], path: '/learn/tech/go' },
      { id: 'string-builder', name: 'Builder', aliases: [], path: '/learn/tech/string-builder' },
    ],
    ...options,
  });
  render(<WorkbenchView />, { wrapper: createPlatformTestWrapper(harness.host) });
  return harness;
}

const PAGE_SCREEN = {
  moduleId: 'course-workbench',
  moduleTitle: 'Course Workbench',
  category: 'Learning',
  icon: Cpu,
  hue: 'cyan',
  path: '/erp/course-workbench',
  modulePath: '/erp/course-workbench',
} as const;

/** The Workbench as its own ERP module page, not a Studio drawer or Canvas panel. */
function renderOnModulePage(options: TestPlatformHostOptions = {}) {
  const harness = createTestPlatformHost({
    moduleId: 'course-workbench',
    context: { courseId: 'golang-tiny' },
    studyKits,
    ...options,
  });
  const view = render(
    <ModuleScreenScope screen={PAGE_SCREEN}>
      <WorkbenchView />
    </ModuleScreenScope>,
    { wrapper: createPlatformTestWrapper(harness.host) },
  );
  return { harness, view };
}

const choose = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('course-workbench platform module', () => {
  it('keeps its page, studio action, panel and command', async () => {
    expect(validateModule(mod)).toEqual({ ok: true, errors: [] });
    expect((await mod.pages![0]!.load!()).default).toBe(WorkbenchView);
    expect((await mod.studioActions![0]!.load()).default).toBe(WorkbenchView);
    expect((await mod.panels![0]!.loadBody()).default).toBe(WorkbenchView);
    const harness = createTestPlatformHost({ moduleId: 'course-workbench' });
    await mod.commands![0]!.run(harness.host);
    expect(harness.navigations).toEqual(['/erp/course-workbench']);
  });

  it('opens the course from the studio context and switches courses', async () => {
    const harness = renderWorkbench();
    expect((screen.getByLabelText('Course') as HTMLSelectElement).value).toBe('golang-tiny');
    expect(await screen.findByText('Go Runtime & Idiom Workbench')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Course map' }));
    expect(harness.navigations).toEqual(['/learn/map/golang-tiny']);

    choose('Course', 'algorithms');
    expect(await screen.findByText('Algorithm Pattern Workbench')).toBeTruthy();
    expect(harness.host.state.getLocal('last-kit', '')).toBe('algorithms');

    choose('Course', 'design');
    expect(await screen.findByText('The toolkit could not be loaded')).toBeTruthy();
  });

  it('renders every toolkit tool from the schema', async () => {
    const harness = renderWorkbench();
    await screen.findByText('Do you append to a shared slice?');
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(screen.getByText('Spare capacity aliases.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, keep it' }));
    expect(screen.getByText('Full-slice expression')).toBeTruthy();
    expect(screen.getByText('s[:n:n]').tagName).toBe('CODE');
    expect(screen.getByText('s[:n:n]').getAttribute('dir')).toBe('ltr');
    fireEvent.click(screen.getByRole('button', { name: 'go-tiny-full-slice-capacity' }));
    expect(harness.navigations).toEqual(['/learn/studio?item=go-tiny-full-slice-capacity']);
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.getByText('Do you append to a shared slice?')).toBeTruthy();

    choose('Tool', 'calculator:growth');
    expect(screen.getByText('len=20, cap=32')).toBeTruthy();
    expect(screen.getByText('6 allocs')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Appends/), { target: { value: '1' } });
    expect(screen.getByText('len=1, cap=1')).toBeTruthy();

    choose('Tool', 'comparison:lookups');
    expect(screen.getByRole('columnheader', { name: 'Order' })).toBeTruthy();
    expect(screen.getByText('Sort keys before printing.')).toBeTruthy();

    choose('Tool', 'idioms:idioms');
    expect(screen.getByLabelText('Go idiom').textContent).toBe('var b strings.Builder');

    choose('Tool', 'memory:headers');
    expect(screen.getByText('Step 1 of 2: Reslice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByLabelText('Output').textContent).toBe('[1 2 9]');

    choose('Tool', 'clinic:clinic');
    fireEvent.click(screen.getByRole('button', { name: 'The defer runs first' }));
    expect(screen.getByText('Defers run last.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Arguments are evaluated at the defer' }));
    expect(screen.getByLabelText('Fixed code').textContent).toContain('func()');
    expect(screen.getByLabelText('Fixed code').getAttribute('dir')).toBe('ltr');

    choose('Tool', 'reference:reference');
    expect(screen.getByText('Never copy a Builder.')).toBeTruthy();

    choose('Tool', 'scenarios');
    expect(screen.getByText('Pre-size buffers.')).toBeTruthy();
  });

  it('runs a spaced-repetition session and persists each grade', async () => {
    const harness = renderWorkbench();
    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    expect(await screen.findByText('When are defer arguments evaluated?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(screen.getByText('Not at return.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    expect(screen.getByText('When the defer statement runs.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Good · 1 day' }));

    const stored = serializeLog({ 'fc-defer': [1, TODAY + 1, NOW] });
    expect(harness.host.state.getLocal('srs.kit.golang-tiny', null)).toEqual(stored);
    expect(await harness.host.state.readCloud('srs.kit.golang-tiny')).toEqual(stored);

    expect(screen.getByText('How do you build a string in a loop?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByText('How do you build a string in a loop?')).toBeTruthy();
    expect(harness.host.state.getLocal('srs.kit.golang-tiny', null)).toEqual(
      serializeLog({ 'fc-defer': [1, TODAY + 1, NOW], 'fc-builder': [0, TODAY, NOW] }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Easy · 3 days' }));
    expect(screen.getByText('Session complete')).toBeTruthy();
    expect(screen.getByText('Next review in 1 day.')).toBeTruthy();
  });

  it('skips cards that are not due and studies the Tech Encyclopedia deck', async () => {
    const harness = renderWorkbench({
      initialState: { 'srs.kit.golang-tiny': { 'fc-defer': [2, TODAY + 3] } },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    expect(await screen.findByText('How do you build a string in a loop?')).toBeTruthy();
    expect(screen.getByText('1 of 2 studied')).toBeTruthy();

    choose('Deck', 'encyclopedia');
    expect(await screen.findByText('[Go] What is a goroutine?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go in the Tech Encyclopedia' }));
    expect(harness.navigations).toEqual(['/learn/tech/go']);
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good · 1 day' }));
    expect(harness.host.state.getLocal('srs.encyclopedia', null)).toEqual(
      serializeLog({ 'go--term-0': [1, TODAY + 1, NOW] }),
    );
  });

  it('searches the glossary and links terms to lessons and Tech Encyclopedia entries', async () => {
    const harness = renderWorkbench();
    fireEvent.click(screen.getByRole('tab', { name: 'Glossary' }));
    expect(await screen.findByText('2 of 2 terms')).toBeTruthy();
    // An entry's own name links; an alias (Go's "goroutine") does not.
    fireEvent.click(await screen.findByRole('button', { name: 'Tech Encyclopedia: Builder' }));
    expect(harness.navigations).toEqual(['/learn/tech/string-builder']);
    expect(screen.getAllByRole('button', { name: /^Tech Encyclopedia/ })).toHaveLength(1);

    fireEvent.change(screen.getByLabelText('Search the glossary'), { target: { value: 'buffer' } });
    expect(screen.getByText('1 of 2 terms')).toBeTruthy();
    expect(screen.queryByText('GOROUTINE')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lesson: Strings' }));
    expect(harness.navigations.at(-1)).toBe('/learn/studio?item=go-tiny-strings-builder');
  });

  it('shows the cheatsheet by topic and its reference cards', async () => {
    renderWorkbench();
    fireEvent.click(screen.getByRole('tab', { name: 'Cheatsheet' }));
    expect(await screen.findByText('Go (Micro) cheatsheet')).toBeTruthy();
    expect(screen.getByText('Defer arguments are evaluated immediately.')).toBeTruthy();
    expect(screen.getByText('Use a Builder in loops.')).toBeTruthy();

    choose('Show', 'topic:strings');
    expect(screen.queryByText('Defer arguments are evaluated immediately.')).toBeNull();
    expect(screen.queryByText('Never copy a Builder.')).toBeNull();

    choose('Show', 'deck:reference');
    expect(screen.queryByText('Use a Builder in loops.')).toBeNull();
    expect(screen.getByText('Never copy a Builder.')).toBeTruthy();
  });

  it('remembers the open tab and ignores a stored tab it does not know', async () => {
    renderWorkbench({ initialState: { 'last-tab': 'glossary' } });
    expect(await screen.findByText('2 of 2 terms')).toBeTruthy();
    cleanup();

    const harness = renderWorkbench({ initialState: { 'last-tab': 'cheatsheet' } });
    expect(await screen.findByText('Go (Micro) cheatsheet')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Tools' }));
    expect(harness.host.state.getLocal('last-tab', '')).toBe('tools');
    cleanup();

    renderWorkbench({ initialState: { 'last-tab': 'notes' } });
    expect(screen.getByRole('tab', { name: 'Tools' }).getAttribute('aria-selected')).toBe('true');
  });

  it('picks tools from the grouped tool list and remembers hiding it', async () => {
    const harness = renderWorkbench();
    await screen.findByText('Do you append to a shared slice?');
    const rail = screen.getByRole('navigation', { name: 'Toolkit tools' });
    expect(within(rail).getByText('Calculators')).toBeTruthy();
    fireEvent.click(within(rail).getByRole('button', { name: 'Slice growth' }));
    expect(screen.getByText('len=20, cap=32')).toBeTruthy();
    expect((screen.getByLabelText('Tool') as HTMLSelectElement).value).toBe('calculator:growth');
    expect(
      within(rail).getByRole('button', { name: 'Slice growth' }).getAttribute('aria-current'),
    ).toBe('true');

    const toggle = screen.getByRole('button', { name: 'Tool list' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    expect(screen.queryByRole('navigation', { name: 'Toolkit tools' })).toBeNull();
    expect(harness.host.state.getLocal('pref.tool-rail', true)).toBe(false);
    expect(screen.getByText('len=20, cap=32')).toBeTruthy();
  });

  it('groups the glossary by topic on request', async () => {
    const harness = renderWorkbench();
    fireEvent.click(screen.getByRole('tab', { name: 'Glossary' }));
    await screen.findByText('2 of 2 terms');
    expect(screen.queryByRole('heading', { name: 'Concurrency' })).toBeNull();

    fireEvent.click(screen.getByRole('switch', { name: 'Group by topic' }));
    expect(
      screen.getByRole('switch', { name: 'Group by topic' }).getAttribute('aria-checked'),
    ).toBe('true');
    const concurrency = screen.getByRole('region', { name: 'Concurrency' });
    expect(within(concurrency).getByText('GOROUTINE')).toBeTruthy();
    expect(within(concurrency).getByText('1 term')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Strings' })).getByText('BUILDER'),
    ).toBeTruthy();
    expect(harness.host.state.getLocal('pref.glossary-by-topic', false)).toBe(true);
  });

  it('hides the session stats while reviewing flashcards', async () => {
    const harness = renderWorkbench();
    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    await screen.findByText('When are defer arguments evaluated?');
    expect(screen.getByText('2 left in this session')).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: 'Session stats' }));
    expect(screen.queryByText('2 left in this session')).toBeNull();
    expect(screen.queryByRole('progressbar', { name: 'Session progress' })).toBeNull();
    expect(screen.getByText('When are defer arguments evaluated?')).toBeTruthy();
    expect(harness.host.state.getLocal('pref.session-stats', true)).toBe(false);
  });

  it('explains an install without study kits', () => {
    renderWorkbench({ studyKits: [] });
    expect(screen.getByText('No course study kits installed')).toBeTruthy();
  });

  it('opens another installed course when the open one is removed', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
    });
    const { kits } = harness.host.courseStudy;
    const view = (installed: typeof kits) => (
      <PlatformHostProvider
        value={{ ...harness.host, courseStudy: { ...harness.host.courseStudy, kits: installed } }}
      >
        <WorkbenchView />
      </PlatformHostProvider>
    );
    const { rerender } = render(view(kits));
    expect((screen.getByLabelText('Course') as HTMLSelectElement).value).toBe('golang-tiny');
    rerender(view(kits.filter((kit) => kit.id !== 'golang-tiny')));
    expect(screen.queryByText('No course study kits installed')).toBeNull();
    expect((screen.getByLabelText('Course') as HTMLSelectElement).value).toBe('algorithms');
    expect(await screen.findByText('Algorithm Pattern Workbench')).toBeTruthy();
  });

  it('opens the course that owns the open category, else the editor language’s course', () => {
    const kitShown = () => (screen.getByLabelText('Course') as HTMLSelectElement).value;
    const { unmount } = render(<WorkbenchView />, {
      wrapper: createPlatformTestWrapper(
        createTestPlatformHost({
          context: { courseId: 'arrays', language: 'go' },
          studyKits,
          initialState: { 'last-kit': 'algorithms' },
        }).host,
      ),
    });
    expect(kitShown()).toBe('data-structures');
    unmount();

    render(<WorkbenchView />, {
      wrapper: createPlatformTestWrapper(
        createTestPlatformHost({
          context: { courseId: 'interview-prep', language: 'go' },
          studyKits,
          initialState: { 'last-kit': 'algorithms' },
        }).host,
      ),
    });
    expect(kitShown()).toBe('golang-tiny');
  });

  it('keeps the chosen tool and the review session when the host is rebuilt', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
    });
    const view = (value: PlatformHost) => (
      <PlatformHostProvider value={value}>
        <WorkbenchView />
      </PlatformHostProvider>
    );
    // The Learn shell builds a new host on every path, search, theme or navigation change.
    const rebuilt = (path: string): PlatformHost => ({
      ...host,
      context: { ...host.context, path },
    });
    const { rerender } = render(view(host));
    await screen.findByText('Do you append to a shared slice?');
    choose('Tool', 'calculator:growth');
    rerender(view(rebuilt('/learn/studio?item=a')));
    expect((screen.getByLabelText('Tool') as HTMLSelectElement).value).toBe('calculator:growth');
    expect(screen.getByText('len=20, cap=32')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    await screen.findByText('When are defer arguments evaluated?');
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good · 1 day' }));
    rerender(view(rebuilt('/learn/studio?item=b')));
    expect(screen.getByText('How do you build a string in a loop?')).toBeTruthy();
    expect(screen.getByText('1 left in this session')).toBeTruthy();
  });

  it('writes the merged review log back when cloud progress lands after a grade', async () => {
    const key = 'srs.kit.golang-tiny';
    const remote = { 'fc-builder': [2, TODAY + 3] };
    const harness = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
      initialState: { [key]: remote },
    });
    // A fresh device: the earlier progress is only in the cloud, and its read is slow.
    harness.host.state.removeLocal(key);
    let deliver = () => {};
    const state: ModuleStateStore = {
      ...harness.host.state,
      hydrate<T>(hydrateKey: string, applyRemote: (value: T, accountId: string) => void) {
        if (hydrateKey === key) deliver = () => applyRemote(remote as T, 'acct-test');
        return () => {};
      },
    };
    render(
      <PlatformHostProvider value={{ ...harness.host, state }}>
        <WorkbenchView />
      </PlatformHostProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    await screen.findByText('When are defer arguments evaluated?');
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good · 1 day' }));
    expect(await state.readCloud(key)).toEqual(serializeLog({ 'fc-defer': [1, TODAY + 1, NOW] }));

    act(() => deliver());
    const merged = serializeLog({ 'fc-defer': [1, TODAY + 1, NOW], 'fc-builder': [2, TODAY + 3] });
    expect(state.getLocal(key, null)).toEqual(merged);
    expect(await state.readCloud(key)).toEqual(merged);
    expect(screen.getByText('2 of 2 studied')).toBeTruthy();
  });

  it('does not write back a review log the cloud already holds', async () => {
    const harness = renderWorkbench({
      initialState: { 'srs.kit.golang-tiny': { 'fc-defer': [2, TODAY + 3] } },
    });
    const scheduleWrite = vi.spyOn(harness.host.state, 'scheduleWrite');
    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    expect(await screen.findByText('1 of 2 studied')).toBeTruthy();
    expect(scheduleWrite).not.toHaveBeenCalled();
  });

  it('preserves a failed review when an older long-interval cloud review arrives', async () => {
    const key = 'srs.kit.golang-tiny';
    const remote = { 'fc-defer': [5, TODAY + 29] };
    const harness = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
      initialState: { [key]: remote },
    });
    harness.host.state.removeLocal(key);
    let deliver = () => {};
    const state: ModuleStateStore = {
      ...harness.host.state,
      hydrate<T>(hydrateKey: string, applyRemote: (value: T, accountId: string) => void) {
        if (hydrateKey === key) deliver = () => applyRemote(remote as T, 'acct-test');
        return () => {};
      },
    };
    render(
      <PlatformHostProvider value={{ ...harness.host, state }}>
        <WorkbenchView />
      </PlatformHostProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards' }));
    await screen.findByText('When are defer arguments evaluated?');
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Again' }));

    act(() => deliver());

    const local = state.getLocal<Record<string, number[]>>(key, {});
    expect(local['fc-defer']?.slice(0, 2)).toEqual([0, TODAY]);
    expect(await state.readCloud(key)).toEqual(local);
    expect(screen.getByText('1 due')).toBeTruthy();
  });

  it('retries a study kit part that failed to load', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
      initialState: { 'last-tab': 'glossary' },
    });
    const realLoad = harness.host.courseStudy.load;
    let failures = 1;
    const courseStudy = {
      ...harness.host.courseStudy,
      load: ((kitId, part) =>
        failures-- > 0
          ? Promise.reject(new Error('Network down'))
          : realLoad(kitId, part)) as typeof realLoad,
    };
    render(
      <PlatformHostProvider value={{ ...harness.host, courseStudy }}>
        <WorkbenchView />
      </PlatformHostProvider>,
    );
    expect(await screen.findByText('The glossary could not be loaded')).toBeTruthy();
    expect(within(screen.getByRole('alert')).getByText('Network down')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('2 of 2 terms')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lists the glossary compactly, clears a dead-end search and focuses search with /', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
      initialState: { 'last-tab': 'glossary' },
    });
    render(
      <ModuleScreenScope
        screen={{
          moduleId: 'course-workbench',
          moduleTitle: 'Course Workbench',
          category: 'Learning',
          icon: Cpu,
          hue: 'cyan',
          path: '/erp/course-workbench',
          modulePath: '/erp/course-workbench',
        }}
      >
        <WorkbenchView />
      </ModuleScreenScope>,
      { wrapper: createPlatformTestWrapper(harness.host) },
    );
    await screen.findByText('2 of 2 terms');
    const layout = screen.getByRole('group', { name: 'Glossary layout' });
    fireEvent.click(within(layout).getByRole('button', { name: 'List' }));
    expect(within(layout).getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(harness.host.state.getLocal('pref.glossary-layout', '')).toBe('list');
    expect(screen.getByText('GOROUTINE')).toBeTruthy();

    const search = screen.getByLabelText('Search the glossary');
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(search);

    fireEvent.change(search, { target: { value: 'no such term' } });
    expect(screen.getByText('No matching terms')).toBeTruthy();
    expect(screen.getByText('Nothing matches “no such term”. Try a shorter search.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('2 of 2 terms')).toBeTruthy();
    expect(document.activeElement).toBe(search);
  });

  it('reviews flashcards from the keyboard on the module page only', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'course-workbench',
      context: { courseId: 'golang-tiny' },
      studyKits,
      initialState: { 'last-tab': 'flashcards' },
    });
    const view = render(
      <ModuleScreenScope
        screen={{
          moduleId: 'course-workbench',
          moduleTitle: 'Course Workbench',
          category: 'Learning',
          icon: Cpu,
          hue: 'cyan',
          path: '/erp/course-workbench',
          modulePath: '/erp/course-workbench',
        }}
      >
        <WorkbenchView />
      </ModuleScreenScope>,
      { wrapper: createPlatformTestWrapper(harness.host) },
    );
    await screen.findByText('When are defer arguments evaluated?');
    const show = screen.getByRole('button', { name: 'Show answer' });
    expect(show.getAttribute('aria-keyshortcuts')).toBe('Space');

    fireEvent.keyDown(document.body, { key: '2' });
    expect(harness.host.state.getLocal('srs.kit.golang-tiny', null)).toBeNull();
    fireEvent.keyDown(show, { key: ' ' });
    expect(screen.queryByText('When the defer statement runs.')).toBeNull();

    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByText('When the defer statement runs.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Good · 1 day' }).getAttribute('aria-keyshortcuts'),
    ).toBe('2');
    fireEvent.keyDown(document.body, { key: '2' });
    expect(harness.host.state.getLocal('srs.kit.golang-tiny', null)).toEqual(
      serializeLog({ 'fc-defer': [1, TODAY + 1, NOW] }),
    );
    expect(screen.getByText('How do you build a string in a loop?')).toBeTruthy();
    view.unmount();

    renderWorkbench({ initialState: { 'last-tab': 'flashcards' } });
    await screen.findByText('When are defer arguments evaluated?');
    expect(
      screen.getByRole('button', { name: 'Show answer' }).getAttribute('aria-keyshortcuts'),
    ).toBeNull();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.queryByText('When the defer statement runs.')).toBeNull();
  });

  it('explains a deck without cards', async () => {
    renderWorkbench({
      studyKits: [{ id: 'golang-tiny', title: 'Go (Micro)', flashcards: [] }],
      initialState: { 'last-tab': 'flashcards' },
    });
    expect(await screen.findByText('This deck has no cards')).toBeTruthy();
    expect(screen.getByText('0 cards')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open the Tech Encyclopedia deck' }));
    expect((screen.getByLabelText('Deck') as HTMLSelectElement).value).toBe('encyclopedia');
  });
  it('keeps the Workbench working when one tool or tab cannot be drawn', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reported = vi.fn();
    vi.stubGlobal('reportError', reported);
    const broken = structuredClone(goToolkit) as unknown as {
      memoryInspectors: { scenarios: { steps: { stack?: unknown }[] }[] }[];
    };
    delete broken.memoryInspectors[0]!.scenarios[0]!.steps[0]!.stack;
    renderWorkbench({
      studyKits: [
        {
          id: 'golang-tiny',
          title: 'Go (Micro)',
          toolkit: broken as unknown as CourseStudyToolkit,
          glossary: [{ ...glossary[0]!, examples: undefined as unknown as string[] }],
        },
      ],
    });
    await screen.findByText('Do you append to a shared slice?');

    choose('Tool', 'memory:headers');
    const failure = screen.getByRole('alert');
    expect(within(failure).getByText('Could not show the “Slice headers” tool.')).toBeTruthy();
    expect(reported).toHaveBeenCalledTimes(1);
    expect(reported.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(within(failure).getByText('The rest of the Workbench still works.')).toBeTruthy();
    expect(document.activeElement).toBe(within(failure).getByRole('button', { name: 'Try again' }));
    broken.memoryInspectors[0]!.scenarios[0]!.steps[0]!.stack = [];
    fireEvent.click(within(failure).getByRole('button', { name: 'Try again' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next step' }));
    choose('Tool', 'calculator:growth');
    expect(screen.getByText('len=20, cap=32')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Glossary' }));
    expect(await screen.findByText('Could not show the glossary.')).toBeTruthy();
    expect(reported).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Course')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Tools' }));
    expect(await screen.findByText('Go Runtime & Idiom Workbench')).toBeTruthy();
    expect(screen.queryByText('Could not show the glossary.')).toBeNull();
    errors.mockRestore();
    vi.unstubAllGlobals();
  });

  it('keeps focus in a flashcard review while its buttons change', async () => {
    renderWorkbench({ initialState: { 'last-tab': 'flashcards' } });
    await screen.findByText('When are defer arguments evaluated?');
    const press = (name: string) => {
      const button = screen.getByRole('button', { name });
      button.focus();
      fireEvent.click(button);
    };
    press('Hint');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show answer' }));
    press('Show answer');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Good · 1 day' }));
    press('Good · 1 day');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show answer' }));
    press('Show answer');
    press('Easy · 3 days');
    expect(screen.getByText('Session complete')).toBeTruthy();
    expect(document.activeElement?.textContent).toContain('Session complete');
  });

  it('keeps focus in the decision tree and the memory inspector as they step', async () => {
    renderWorkbench();
    await screen.findByText('Do you append to a shared slice?');
    const yes = screen.getByRole('button', { name: 'Yes' });
    yes.focus();
    fireEvent.click(yes);
    expect(document.activeElement?.textContent).toContain('Must the caller keep its view?');
    const startOver = screen.getByRole('button', { name: 'Start over' });
    startOver.focus();
    fireEvent.click(startOver);
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    expect(document.activeElement?.textContent).toContain('Do you append to a shared slice?');

    choose('Tool', 'calculator:growth');
    const capacity = screen.getByLabelText('Initial capacity') as HTMLInputElement;
    fireEvent.change(capacity, { target: { value: '' } });
    expect(capacity.value).toBe('');
    expect(screen.getByText('len=20, cap=32')).toBeTruthy();

    choose('Tool', 'memory:headers');
    const next = screen.getByRole('button', { name: 'Next step' });
    next.focus();
    fireEvent.click(next);
    expect(screen.getByText('Step 2 of 2: Append')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Previous step' }));
  });

  it('leads its module page with an h1 and keeps drawer headings under the drawer', async () => {
    const { view } = renderOnModulePage({ initialState: { 'last-tab': 'cheatsheet' } });
    expect(screen.getByRole('heading', { level: 1, name: 'Course Workbench' })).toBeTruthy();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Go (Micro) cheatsheet' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Defer' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Go reference' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 4, name: 'strings.Builder' })).toBeTruthy();
    view.unmount();

    renderWorkbench({ initialState: { 'last-tab': 'cheatsheet' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Course Workbench' })).toBeTruthy();
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Go (Micro) cheatsheet' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 4, name: 'Defer' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 5, name: 'strings.Builder' })).toBeTruthy();
  });

  it('names each tab panel by its tab and moves between tabs with the arrow keys', async () => {
    renderWorkbench();
    await screen.findByText('Do you append to a shared slice?');
    expect(screen.getByRole('tablist', { name: 'Workbench views' })).toBeTruthy();
    const tools = screen.getByRole('tab', { name: 'Tools' });
    expect(tools.getAttribute('aria-controls')).toBe(
      screen.getByRole('tabpanel', { name: 'Tools' }).id,
    );

    tools.focus();
    fireEvent.keyDown(tools, { key: 'ArrowRight' });
    const flashcards = screen.getByRole('tab', { name: 'Flashcards' });
    expect(flashcards.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(flashcards);
    expect(flashcards.getAttribute('aria-controls')).toBe(
      screen.getByRole('tabpanel', { name: 'Flashcards' }).id,
    );
    expect(await screen.findByText('When are defer arguments evaluated?')).toBeTruthy();
  });

  it('leaves the flashcard keys alone while a modal dialog or a toolbar popup is open', async () => {
    renderOnModulePage({ initialState: { 'last-tab': 'flashcards' } });
    await screen.findByText('When are defer arguments evaluated?');
    const answer = 'When the defer statement runs.';

    const popup = document.createElement('div');
    popup.setAttribute('data-erp-popup', '');
    document.body.append(popup);
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.queryByText(answer)).toBeNull();
    popup.remove();

    const dialog = document.createElement('dialog');
    const matches = dialog.matches.bind(dialog);
    // happy-dom parses `:modal` but never matches it; a browser matches a showModal() dialog.
    vi.spyOn(dialog, 'matches').mockImplementation(
      (selector: string) => selector === ':modal' || matches(selector),
    );
    document.body.append(dialog);
    dialog.showModal();
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.queryByText(answer)).toBeNull();
    dialog.close();
    dialog.remove();

    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByText(answer)).toBeTruthy();
  });
});
