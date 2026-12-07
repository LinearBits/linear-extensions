// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PlatformContextProvider, PlatformHostProvider, validateModule } from '@linearbits/sdk';
import { createPlatformTestWrapper, createTestPlatformHost } from '@linearbits/sdk/testing';
import studyJournalModule from './module';
import AdminPanel from './AdminPanel';
import HomePage from './HomePage';
import Panel from './Panel';
import SettingsTab from './SettingsTab';
import StudioJournalDrawer from './StudioJournalDrawer';

describe('study-journal full-stack platform module', () => {
  it('validates cleanly under the unified @linearbits/sdk contract', () => {
    expect(validateModule(studyJournalModule)).toEqual({ ok: true, errors: [] });
    expect(studyJournalModule.studioActions?.[0]?.surfaces).toEqual(['problem', 'lesson']);
    expect(studyJournalModule.shortcuts?.[0]?.keys).toBe('Alt+Shift+J');
  });

  it('persists a studio takeaway against /api/ext/study-journal/entries/{itemId}', async () => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: {
        route: '/workspace',
        problemId: 'two-sum',
        lessonId: null,
        courseId: 'arrays',
        language: 'python',
        theme: 'dark',
      },
      fetchImpl: async (path: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        const parsedBody = init?.body ? JSON.parse(String(init.body)) : null;
        calls.push({ url: path, method, body: parsedBody });
        if (method === 'PUT') {
          return Response.json({
            entry: {
              itemId: 'two-sum',
              language: 'python',
              takeaway: (parsedBody as { takeaway: string }).takeaway,
              invariantNote: (parsedBody as { invariantNote: string }).invariantNote,
              verifiedSolves: 1,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          });
        }
        return Response.json({ entries: [] });
      },
    });

    render(<StudioJournalDrawer />, { wrapper: createPlatformTestWrapper(host) });

    fireEvent.change(screen.getByLabelText('Studio takeaway'), {
      target: { value: 'Single pass hash map lookup.' },
    });
    fireEvent.change(screen.getByLabelText('Studio invariant'), {
      target: { value: 'seen maps values before index i.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await screen.findByText('Saved');
    expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/two-sum'))).toBe(true);
  });

  it('prefills the journal form from ?item= query deep-links emitted by Global Search', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: {
        route: 'ext',
        path: '/erp/study-journal',
        search: '?item=binary-search',
      },
      fetchImpl: async () =>
        Response.json({
          entries: [
            {
              itemId: 'binary-search',
              language: 'go',
              takeaway: 'Maintain monotonic predicate across [lo, hi].',
              invariantNote: 'target in [lo, hi] at loop head.',
              verifiedSolves: 2,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          ],
        }),
    });

    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    expect((screen.getByLabelText('Problem or lesson ID') as HTMLInputElement).value).toBe(
      'binary-search',
    );
    await screen.findByText('2 verified');
    // The prefill effect runs after the entries render, so it can land a commit later.
    await waitFor(() =>
      expect((screen.getByLabelText('Key takeaway') as HTMLInputElement).value).toBe(
        'Maintain monotonic predicate across [lo, hi].',
      ),
    );
  });

  it('searches, sorts and edits saved entries and remembers the view choices', async () => {
    const entry = (itemId: string, updatedAt: string, invariantNote: string) => ({
      itemId,
      language: 'go',
      takeaway: `${itemId} takeaway`,
      invariantNote,
      verifiedSolves: 0,
      createdAt: updatedAt,
      updatedAt,
    });
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: {
        entries: [
          entry('binary-search', '2026-11-20T00:00:00Z', 'target in [lo, hi].'),
          entry('two-sum', '2026-11-28T00:00:00Z', 'seen holds values before i.'),
        ],
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    const list = await screen.findByRole('list');
    const ids = () =>
      within(list)
        .getAllByRole('heading')
        .map((heading) => heading.textContent);
    expect(ids()).toEqual(['two-sum', 'binary-search']);

    fireEvent.change(screen.getByLabelText('Sort entries'), { target: { value: 'az' } });
    expect(ids()).toEqual(['binary-search', 'two-sum']);
    expect(harness.host.state.getLocal('pref.sort', '')).toBe('az');

    fireEvent.change(screen.getByLabelText('Search entries'), { target: { value: 'SEEN' } });
    expect(ids()).toEqual(['two-sum']);
    expect(screen.getByText('1 of 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: 'Invariants' }));
    expect(screen.queryByText('Invariant: seen holds values before i.')).toBeNull();
    expect(harness.host.state.getLocal('pref.show-invariants', true)).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Edit two-sum' }));
    expect((screen.getByLabelText('Problem or lesson ID') as HTMLInputElement).value).toBe(
      'two-sum',
    );
    expect((screen.getByLabelText('Key takeaway') as HTMLInputElement).value).toBe(
      'two-sum takeaway',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Hide the editor' }));
    expect(screen.queryByLabelText('Key takeaway')).toBeNull();
    expect(harness.host.state.getLocal('pref.editor-open', true)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Record a takeaway' }));
    expect(screen.getByLabelText('Key takeaway')).toBeTruthy();
  });

  it('keeps the solve reminder as an accessible switch', () => {
    const { host } = createTestPlatformHost({ moduleId: 'study-journal' });
    render(<SettingsTab />, { wrapper: createPlatformTestWrapper(host) });
    const reminder = screen.getByRole('switch', {
      name: 'Remind me to record an invariant after solving a problem',
    });
    expect(reminder.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(reminder);
    expect(reminder.getAttribute('aria-checked')).toBe('true');
    expect(host.state.getLocal('notifyOnSolve', false)).toBe(true);
  });

  it('fills a deep-linked entry once, so a save still clears the form', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      context: { search: '?item=two-sum' },
      initialState: {
        entries: [
          {
            itemId: 'two-sum',
            language: '',
            takeaway: 'Hash the complement.',
            invariantNote: '',
            verifiedSolves: 0,
            createdAt: '2026-11-27T00:00:00Z',
            updatedAt: '2026-11-27T00:00:00Z',
          },
        ],
      },
    });
    const page = (search: string) => (
      <PlatformContextProvider value={{ ...host.context, search }}>
        <HomePage />
      </PlatformContextProvider>
    );
    const { rerender } = render(page('?item=two-sum'), {
      wrapper: createPlatformTestWrapper(host),
    });
    const takeaway = () => (screen.getByLabelText('Key takeaway') as HTMLInputElement).value;
    await waitFor(() => expect(takeaway()).toBe('Hash the complement.'));
    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Hash the complement in one pass.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    await screen.findByText('Hash the complement in one pass.');
    expect(takeaway()).toBe('');

    rerender(page(''));
    expect(takeaway()).toBe('');
    rerender(page('?item=two-sum'));
    await waitFor(() => expect(takeaway()).toBe('Hash the complement in one pass.'));
  });

  it('asks before deleting an entry and keeps it on cancel', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: {
        entries: [
          {
            itemId: 'two-sum',
            language: '',
            takeaway: 'Hash the complement.',
            invariantNote: '',
            verifiedSolves: 0,
            createdAt: '2026-11-27T00:00:00Z',
            updatedAt: '2026-11-27T00:00:00Z',
          },
        ],
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete two-sum' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete this journal entry?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText('Hash the complement.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete two-sum' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }));
    expect(await screen.findByText('No journal entries yet')).toBeTruthy();
    expect(harness.host.state.getLocal('entries', [{}])).toEqual([]);
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Entries' }));
    });
  });

  it('opens the editor for a deep link without changing the remembered choice', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      context: { search: '?item=two-sum' },
      initialState: { 'pref.editor-open': false },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    // The deep link opens the editor once the entries have loaded.
    const itemField = (await screen.findByLabelText('Problem or lesson ID')) as HTMLInputElement;
    expect(itemField.value).toBe('two-sum');
    expect(harness.host.state.getLocal('pref.editor-open', true)).toBe(false);
  });

  it('fills a deep-linked entry once a failed load is retried', async () => {
    let failures = 1;
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { search: '?item=two-sum' },
      fetchImpl: async () => {
        if (failures-- > 0) throw new TypeError('Failed to fetch');
        return Response.json({
          entries: [
            {
              itemId: 'two-sum',
              language: '',
              takeaway: 'Hash the complement in one pass.',
              invariantNote: '',
              verifiedSolves: 0,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          ],
        });
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect((screen.getByLabelText('Key takeaway') as HTMLInputElement).value).toBe(
        'Hash the complement in one pass.',
      ),
    );
  });

  it('retries a failed load, then lists entries compactly and focuses search with /', async () => {
    let failures = 1;
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      fetchImpl: async () => {
        if (failures-- > 0) throw new TypeError('Failed to fetch');
        return Response.json({
          entries: [
            {
              itemId: 'binary-search',
              language: 'go',
              takeaway: 'Keep the predicate monotonic.',
              invariantNote: '',
              verifiedSolves: 0,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          ],
        });
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    expect(await screen.findByText('Entries could not be loaded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Keep the predicate monotonic.')).toBeTruthy();

    const layout = screen.getByRole('group', { name: 'Entry layout' });
    fireEvent.click(within(layout).getByRole('button', { name: 'List' }));
    expect(harness.host.state.getLocal('pref.entry-layout', '')).toBe('list');
    expect(within(screen.getByRole('list')).getByRole('heading').textContent).toBe('binary-search');

    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(screen.getByLabelText('Search entries'));
  });

  it('reports an HTTP read failure and restores the saved note after retry', async () => {
    let reads = 0;
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { problemId: 'two-sum' },
      fetchImpl: async () =>
        reads++ === 0
          ? new Response(null, { status: 503 })
          : Response.json({
              entries: [
                {
                  itemId: 'two-sum',
                  language: 'go',
                  takeaway: 'Keep the saved complement map.',
                  invariantNote: 'Earlier values remain available.',
                  verifiedSolves: 1,
                  createdAt: '2026-11-27T00:00:00Z',
                  updatedAt: '2026-11-27T00:00:00Z',
                },
              ],
            }),
    });
    render(<StudioJournalDrawer />, { wrapper: createPlatformTestWrapper(host) });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Your saved note could not be loaded')).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect((screen.getByLabelText('Studio takeaway') as HTMLInputElement).value).toBe(
        'Keep the saved complement map.',
      ),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps what the learner typed when the saved studio note arrives late', async () => {
    let deliver: (response: Response) => void = () => {};
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { problemId: 'two-sum' },
      fetchImpl: () =>
        new Promise<Response>((resolve) => {
          deliver = resolve;
        }),
    });
    render(<StudioJournalDrawer />, { wrapper: createPlatformTestWrapper(host) });
    fireEvent.change(screen.getByLabelText('Studio takeaway'), {
      target: { value: 'My fresh takeaway.' },
    });
    await act(async () => {
      deliver(
        Response.json({
          entries: [
            {
              itemId: 'two-sum',
              language: '',
              takeaway: 'An older takeaway.',
              invariantNote: 'An older invariant.',
              verifiedSolves: 0,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          ],
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect((screen.getByLabelText('Studio takeaway') as HTMLInputElement).value).toBe(
      'My fresh takeaway.',
    );
  });

  it('never shows the previous item’s studio note while the next one loads or fails', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { problemId: 'two-sum' },
      fetchImpl: async (path: string) => {
        if (path.includes('binary-search')) throw new TypeError('Failed to fetch');
        return Response.json({
          entries: [
            {
              itemId: 'two-sum',
              language: '',
              takeaway: 'Hash the complement.',
              invariantNote: 'seen holds values before i.',
              verifiedSolves: 0,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          ],
        });
      },
    });
    const drawer = (problemId: string) => (
      <PlatformContextProvider value={{ ...host.context, problemId }}>
        <StudioJournalDrawer />
      </PlatformContextProvider>
    );
    const { rerender } = render(drawer('two-sum'), { wrapper: createPlatformTestWrapper(host) });
    const field = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
    await waitFor(() => expect(field('Studio takeaway')).toBe('Hash the complement.'));
    expect(screen.getByText('Saved')).toBeTruthy();

    rerender(drawer('binary-search'));
    expect(field('Studio takeaway')).toBe('');
    expect(field('Studio invariant')).toBe('');
    expect(screen.queryByText('Saved')).toBeNull();
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Your saved note could not be loaded')).toBeTruthy();
    expect(field('Studio takeaway')).toBe('');
  });

  it('keeps the draft and reports an error when the journal refuses a save', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      fetchImpl: async (_path: string, init?: RequestInit) =>
        init?.method === 'PUT'
          ? Response.json({ error: 'journal entry limit reached' }, { status: 409 })
          : Response.json({ entries: [] }),
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    await screen.findByText('No journal entries yet');
    fireEvent.change(screen.getByLabelText('Problem or lesson ID'), {
      target: { value: 'two-sum' },
    });
    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Hash the complement.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    await waitFor(() =>
      expect(harness.notices).toEqual([
        { message: 'Could not save the Study Journal entry.', tone: 'error' },
      ]),
    );
    expect((screen.getByLabelText('Key takeaway') as HTMLInputElement).value).toBe(
      'Hash the complement.',
    );
    expect(screen.getByText('No journal entries yet')).toBeTruthy();
    expect(harness.host.state.getLocal('entries', [{}])).toEqual([]);
  });

  it('keeps an entry the journal refused to delete', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      fetchImpl: async (_path: string, init?: RequestInit) =>
        init?.method === 'DELETE'
          ? new Response(null, { status: 500 })
          : Response.json({
              entries: [
                {
                  itemId: 'two-sum',
                  language: '',
                  takeaway: 'Hash the complement.',
                  invariantNote: '',
                  verifiedSolves: 0,
                  createdAt: '2026-11-27T00:00:00Z',
                  updatedAt: '2026-11-27T00:00:00Z',
                },
              ],
            }),
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete two-sum' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }));
    await waitFor(() =>
      expect(harness.notices).toEqual([
        { message: 'Could not delete the Study Journal entry.', tone: 'error' },
      ]),
    );
    expect(screen.getByText('Hash the complement.')).toBeTruthy();
    expect(harness.host.state.getLocal<unknown[]>('entries', [])).toHaveLength(1);
  });

  it('keeps the journal on this device when the journal API is off', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      fetchImpl: async () => Response.json({ error: 'disabled' }, { status: 404 }),
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    await screen.findByText('No journal entries yet');
    fireEvent.change(screen.getByLabelText('Problem or lesson ID'), {
      target: { value: 'two-sum' },
    });
    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Hash the complement.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    await screen.findByText('Hash the complement.');
    expect(harness.host.state.getLocal<unknown[]>('entries', [])).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete two-sum' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete entry' }));
    await waitFor(() =>
      expect(harness.notices).toEqual([
        { message: 'Saved Study Journal entry.', tone: 'success' },
        { message: 'Deleted the journal entry for two-sum.', tone: 'success' },
      ]),
    );
    expect(harness.host.state.getLocal<unknown[]>('entries', [{}])).toEqual([]);
  });

  it('keeps what the learner typed for a deep-linked entry when a retried load lands', async () => {
    let failures = 1;
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { search: '?item=two-sum' },
      fetchImpl: async () => {
        if (failures-- > 0) throw new TypeError('Failed to fetch');
        return Response.json({
          entries: [
            {
              itemId: 'two-sum',
              language: '',
              takeaway: 'Hash the complement.',
              invariantNote: '',
              verifiedSolves: 0,
              createdAt: '2026-11-27T00:00:00Z',
              updatedAt: '2026-11-27T00:00:00Z',
            },
          ],
        });
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Hash the complement in one pass.' },
    });
    fireEvent.click(retry);
    await screen.findByText('Hash the complement.');
    expect((screen.getByLabelText('Key takeaway') as HTMLInputElement).value).toBe(
      'Hash the complement in one pass.',
    );
  });

  it('shows the latest notes in the canvas panel with a count', async () => {
    const note = (itemId: string) => ({
      itemId,
      language: '',
      takeaway: `${itemId} takeaway`,
      invariantNote: '',
      verifiedSolves: 0,
      createdAt: '2026-11-27T00:00:00Z',
      updatedAt: '2026-11-27T00:00:00Z',
    });
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: { entries: ['a', 'b', 'c', 'd'].map(note) },
    });
    render(<Panel />, { wrapper: createPlatformTestWrapper(host) });
    expect(screen.getByRole('status', { name: 'Loading journal notes' })).toBeTruthy();
    const list = await screen.findByRole('list', { name: 'Journal notes' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('3 of 4 notes')).toBeTruthy();
  });

  it('asks before an edit replaces a note that is not saved yet', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: {
        entries: [
          {
            itemId: 'two-sum',
            language: '',
            takeaway: 'Hash the complement.',
            invariantNote: '',
            verifiedSolves: 0,
            createdAt: '2026-11-27T00:00:00Z',
            updatedAt: '2026-11-27T00:00:00Z',
          },
        ],
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    const edit = await screen.findByRole('button', { name: 'Edit two-sum' });
    const takeaway = () => (screen.getByLabelText('Key takeaway') as HTMLInputElement).value;
    fireEvent.change(screen.getByLabelText('Problem or lesson ID'), {
      target: { value: 'binary-search' },
    });
    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Keep the predicate monotonic.' },
    });

    fireEvent.click(edit);
    const dialog = screen.getByRole('alertdialog', { name: 'Replace your unsaved note?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(takeaway()).toBe('Keep the predicate monotonic.');

    fireEvent.click(edit);
    fireEvent.click(screen.getByRole('button', { name: 'Replace note' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(takeaway()).toBe('Hash the complement.');

    fireEvent.click(edit);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('says why the journal refused an item ID it cannot store', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      fetchImpl: async (_path: string, init?: RequestInit) =>
        init?.method === 'PUT'
          ? Response.json({ error: 'invalid itemId' }, { status: 400 })
          : Response.json({ entries: [] }),
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    await screen.findByText('No journal entries yet');
    fireEvent.change(screen.getByLabelText('Problem or lesson ID'), {
      target: { value: 'arrays/two sum' },
    });
    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Hash the complement.' },
    });
    expect(screen.getByLabelText('Key takeaway').getAttribute('maxlength')).toBe('4000');
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    await waitFor(() => expect(harness.notices).toHaveLength(1));
    expect(harness.notices[0]?.tone).toBe('error');
    expect(harness.notices[0]?.message).toContain('“arrays/two sum” is not a journal ID');
  });

  it('shows no stale load failure when the studio returns to an item that is loading again', async () => {
    let binaryLoads = 0;
    let deliver: (response: Response) => void = () => {};
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { problemId: 'binary-search' },
      fetchImpl: (path: string) => {
        if (!path.includes('binary-search')) return Promise.resolve(Response.json({ entries: [] }));
        binaryLoads += 1;
        if (binaryLoads === 1) return Promise.reject(new TypeError('Failed to fetch'));
        return new Promise<Response>((resolve) => {
          deliver = resolve;
        });
      },
    });
    const drawer = (problemId: string) => (
      <PlatformContextProvider value={{ ...host.context, problemId }}>
        <StudioJournalDrawer />
      </PlatformContextProvider>
    );
    const { rerender } = render(drawer('binary-search'), {
      wrapper: createPlatformTestWrapper(host),
    });
    expect(await screen.findByRole('alert')).toBeTruthy();

    rerender(drawer('two-sum'));
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(drawer('binary-search'));
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => {
      deliver(Response.json({ entries: [] }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(binaryLoads).toBe(2);
  });
  it('opens the editor with n and marks the shortcut on the header button', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: { 'pref.editor-open': false },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    await screen.findByText('No journal entries yet');
    const record = screen.getAllByRole('button', { name: 'Record a takeaway' });
    expect(record.map((button) => button.getAttribute('aria-keyshortcuts'))).toEqual(['n', null]);
    expect(screen.queryByLabelText('Key takeaway')).toBeNull();

    fireEvent.keyDown(document.body, { key: 'n' });
    expect(document.activeElement).toBe(screen.getByLabelText('Key takeaway'));

    const itemId = screen.getByLabelText('Problem or lesson ID');
    itemId.focus();
    fireEvent.keyDown(itemId, { key: 'n' });
    expect(document.activeElement).toBe(itemId);
  });

  it('tells a search that matches nothing apart from an empty journal and clears it', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: {
        entries: [
          {
            itemId: 'binary-search',
            language: '',
            takeaway: 'Keep the predicate monotonic.',
            invariantNote: '',
            verifiedSolves: 0,
            createdAt: '2026-11-27T00:00:00Z',
            updatedAt: '2026-11-27T00:00:00Z',
          },
        ],
      },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    await screen.findByText('Keep the predicate monotonic.');
    const search = screen.getByLabelText('Search entries');
    fireEvent.change(search, { target: { value: 'heap' } });
    expect(screen.getByText('No matching entries')).toBeTruthy();
    expect(screen.getByText('Nothing matches “heap”. Try a shorter search.')).toBeTruthy();
    expect(screen.queryByText('No journal entries yet')).toBeNull();
    await waitFor(() =>
      expect(document.querySelector('[data-announcer="polite"]')?.textContent).toBe(
        'No entries match “heap”.',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(search);
    expect(screen.getByText('Keep the predicate monotonic.')).toBeTruthy();
  });

  it('points at the missing field when an entry is saved without it, and Enter saves', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    await screen.findByText('No journal entries yet');
    const itemId = screen.getByLabelText('Problem or lesson ID');
    const takeaway = screen.getByLabelText('Key takeaway');

    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(screen.getByText('Enter the problem or lesson ID.')).toBeTruthy();
    expect(itemId.getAttribute('aria-invalid')).toBe('true');
    expect(itemId.getAttribute('aria-required')).toBe('true');
    expect(document.activeElement).toBe(itemId);

    fireEvent.change(itemId, { target: { value: 'two-sum' } });
    fireEvent.submit(takeaway.closest('form')!);
    expect(screen.queryByText('Enter the problem or lesson ID.')).toBeNull();
    expect(screen.getByText('Write the takeaway in one sentence.')).toBeTruthy();
    expect(document.activeElement).toBe(takeaway);

    fireEvent.change(takeaway, { target: { value: 'Hash the complement.' } });
    fireEvent.submit(takeaway.closest('form')!);
    expect(await screen.findByText('Hash the complement.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(harness.notices).toEqual([{ message: 'Saved Study Journal entry.', tone: 'success' }]);
  });

  it('asks before Back to Learn drops a note that is not saved', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(harness.host) });
    await screen.findByText('No journal entries yet');
    fireEvent.click(screen.getByRole('button', { name: 'Back to Learn' }));
    expect(harness.navigations).toEqual(['/learn']);

    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Hash the complement.' },
    });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Back to Learn' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Discard your unsaved note?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(harness.navigations).toEqual(['/learn']);
    expect((screen.getByLabelText('Key takeaway') as HTMLInputElement).value).toBe(
      'Hash the complement.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back to Learn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard note' }));
    expect(harness.navigations).toEqual(['/learn', '/learn']);
  });

  it('says when the studio note is not saved and asks before All notes drops it', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      context: { problemId: 'two-sum' },
    });
    render(<StudioJournalDrawer />, { wrapper: createPlatformTestWrapper(harness.host) });
    const takeaway = screen.getByLabelText('Studio takeaway');
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(screen.getByText('Write a takeaway to save.')).toBeTruthy();
    expect(document.activeElement).toBe(takeaway);

    fireEvent.click(screen.getByRole('button', { name: 'All notes' }));
    expect(harness.navigations).toEqual(['/erp/study-journal']);

    fireEvent.change(takeaway, { target: { value: 'Hash the complement.' } });
    expect(screen.getByRole('status').textContent).toBe('Not saved yet');
    fireEvent.click(screen.getByRole('button', { name: 'All notes' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Discard your unsaved note?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(harness.navigations).toEqual(['/erp/study-journal']);

    fireEvent.submit(takeaway.closest('form')!);
    await screen.findByText('Saved');
    expect(screen.getByRole('status').querySelector('time')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All notes' }));
    expect(harness.navigations).toEqual(['/erp/study-journal', '/erp/study-journal']);
  });

  it('probes the journal API and says when it last checked', async () => {
    let healthy = true;
    const harness = createTestPlatformHost({
      moduleId: 'study-journal',
      fetchImpl: async () =>
        healthy ? Response.json({ ok: true }) : new Response(null, { status: 503 }),
    });
    render(<AdminPanel />, { wrapper: createPlatformTestWrapper(harness.host) });
    expect(screen.getByText('Checking…')).toBeTruthy();
    expect(await screen.findByText('API healthy')).toBeTruthy();
    expect(screen.getByText('Checked').querySelector('time')?.getAttribute('datetime')).toMatch(
      /^\d{4}-\d{2}-\d{2}T/,
    );

    healthy = false;
    const reprobe = screen.getByRole('button', { name: 'Re-probe _health' });
    reprobe.focus();
    fireEvent.click(reprobe);
    expect(reprobe.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(reprobe);
    expect(await screen.findByText('API unreachable')).toBeTruthy();
    expect(document.activeElement).toBe(reprobe);
    fireEvent.click(screen.getByRole('button', { name: 'Open platform modules' }));
    expect(harness.navigations).toEqual(['/admin/extensions']);
  });

  it('keeps the studio note’s saved time current and drops a field error on another item', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(Date.parse('2026-11-30T12:00:00Z'));
    try {
      const { host } = createTestPlatformHost({
        moduleId: 'study-journal',
        viewer: { signedIn: false },
        initialState: {
          entries: [
            {
              itemId: 'two-sum',
              language: '',
              takeaway: 'Hash the complement.',
              invariantNote: '',
              verifiedSolves: 0,
              createdAt: '2026-11-30T11:59:50Z',
              updatedAt: '2026-11-30T11:59:50Z',
            },
          ],
        },
      });
      const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
      const drawer = (problemId: string) => (
        <PlatformContextProvider value={{ ...host.context, problemId }}>
          <StudioJournalDrawer />
        </PlatformContextProvider>
      );
      const { rerender } = render(drawer('two-sum'), { wrapper: createPlatformTestWrapper(host) });
      await waitFor(() =>
        expect(screen.getByRole('status').textContent).toBe(
          `Saved ${relative.format(0, 'second')}`,
        ),
      );
      act(() => {
        vi.advanceTimersByTime(5 * 60_000);
      });
      expect(screen.getByRole('status').textContent).toBe(`Saved ${relative.format(-5, 'minute')}`);

      rerender(drawer('binary-search'));
      await waitFor(() =>
        expect(screen.getByLabelText('Studio takeaway')).toHaveProperty('value', ''),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
      expect(screen.getByText('Write a takeaway to save.')).toBeTruthy();
      rerender(drawer('heap-sort'));
      expect(screen.queryByText('Write a takeaway to save.')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('follows a ?item= link opened on the open page without reading the journal again', async () => {
    let reads = 0;
    const entry = (itemId: string, takeaway: string) => ({
      itemId,
      language: 'go',
      takeaway,
      invariantNote: '',
      verifiedSolves: 0,
      createdAt: '2026-11-27T00:00:00Z',
      updatedAt: '2026-11-27T00:00:00Z',
    });
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { path: '/erp/study-journal', search: '?item=two-sum' },
      fetchImpl: async () => {
        reads += 1;
        return Response.json({
          entries: [
            entry('two-sum', 'Hash the complement.'),
            entry('binary-search', 'Keep the predicate monotonic.'),
          ],
        });
      },
    });
    // The ERP host is a new object after every address change; its services keep their identity.
    const page = (search: string) => (
      <PlatformHostProvider value={{ ...host, context: { ...host.context, search } }}>
        <HomePage />
      </PlatformHostProvider>
    );
    const { rerender } = render(page('?item=two-sum'));
    const field = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
    await waitFor(() => expect(field('Key takeaway')).toBe('Hash the complement.'));

    rerender(page('?item=binary-search'));
    await waitFor(() => expect(field('Key takeaway')).toBe('Keep the predicate monotonic.'));
    expect(field('Problem or lesson ID')).toBe('binary-search');
    expect(reads).toBe(1);

    fireEvent.change(screen.getByLabelText('Key takeaway'), {
      target: { value: 'Shrink the range on every step.' },
    });
    rerender(page('?item=two-sum'));
    const dialog = await screen.findByRole('alertdialog', { name: 'Replace your unsaved note?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(field('Problem or lesson ID')).toBe('binary-search');
    expect(field('Key takeaway')).toBe('Shrink the range on every step.');

    rerender(page('?item=binary-search'));
    rerender(page('?item=two-sum'));
    fireEvent.click(await screen.findByRole('button', { name: 'Replace note' }));
    expect(field('Problem or lesson ID')).toBe('two-sum');
    expect(field('Key takeaway')).toBe('Hash the complement.');
    expect(reads).toBe(1);
  });

  it('leaves n alone while a modal dialog or a toolbar popup is open', async () => {
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: false },
      initialState: { 'pref.editor-open': false },
    });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    await screen.findByText('No journal entries yet');

    const popup = document.createElement('div');
    popup.setAttribute('data-erp-popup', '');
    document.body.append(popup);
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(screen.queryByLabelText('Key takeaway')).toBeNull();
    popup.remove();

    const dialog = document.createElement('dialog');
    const matches = dialog.matches.bind(dialog);
    // happy-dom parses `:modal` but never matches it; a browser matches a showModal() dialog.
    vi.spyOn(dialog, 'matches').mockImplementation(
      (selector: string) => selector === ':modal' || matches(selector),
    );
    document.body.append(dialog);
    dialog.showModal();
    fireEvent.keyDown(document.body, { key: 'n' });
    expect(screen.queryByLabelText('Key takeaway')).toBeNull();
    dialog.close();
    dialog.remove();

    fireEvent.keyDown(document.body, { key: 'n' });
    expect(document.activeElement).toBe(screen.getByLabelText('Key takeaway'));
  });

  it('keeps focus on the studio Save button while the note saves', async () => {
    let answer: (response: Response) => void = () => {};
    const { host } = createTestPlatformHost({
      moduleId: 'study-journal',
      viewer: { signedIn: true, displayName: 'Ada', staff: false },
      context: { problemId: 'two-sum' },
      fetchImpl: (_path: string, init?: RequestInit) =>
        init?.method === 'PUT'
          ? new Promise<Response>((resolve) => {
              answer = resolve;
            })
          : Promise.resolve(Response.json({ entries: [] })),
    });
    render(<StudioJournalDrawer />, { wrapper: createPlatformTestWrapper(host) });
    fireEvent.change(screen.getByLabelText('Studio takeaway'), {
      target: { value: 'Hash the complement.' },
    });
    const save = screen.getByRole('button', { name: 'Save note' });
    save.focus();
    fireEvent.click(save);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(save);

    await act(async () => {
      answer(
        Response.json({
          entry: {
            itemId: 'two-sum',
            language: '',
            takeaway: 'Hash the complement.',
            invariantNote: '',
            verifiedSolves: 0,
            createdAt: '2026-11-27T00:00:00Z',
            updatedAt: '2026-11-27T00:00:00Z',
          },
        }),
      );
    });
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(save.getAttribute('aria-disabled')).toBeNull();
    expect(document.activeElement).toBe(save);
  });
});
