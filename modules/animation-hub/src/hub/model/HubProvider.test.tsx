/** @vitest-environment happy-dom */
import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { apiBase } = vi.hoisted(() => ({ apiBase: 'https://pad.example.test' }));
vi.mock('@linearbits/shared/api', () => ({ apiServerHttpBase: () => apiBase }));

vi.mock('../api/saveApi', () => ({
  fetchAnimations: vi.fn(async () => ({
    animations: [
      { id: 'a', title: 'A', tier: 'curated', difficulty: 'Easy', tags: [] },
      { id: 'b', title: 'B', tier: 'curated', difficulty: 'Easy', tags: [] },
    ],
    problems: [],
    count: 2,
  })),
  fetchAnimationSource: vi.fn(async (_url: string, id: string) => ({
    source: `source:${id}`,
    path: `${id}.ts`,
    revision: '1',
  })),
  saveAnimationSource: vi.fn(),
  loadLocalManifest: vi.fn(),
  runBuild: vi.fn(),
  addProblemAnimation: vi.fn(),
  openAuthoringSession: vi.fn(),
}));

vi.mock('@linear-anim/animations', () => ({ invalidateAnimation: vi.fn() }));
vi.mock('../panels/registry', () => ({ getPanel: (id: string) => ({ id }) }));
vi.mock('./draftStore', () => ({
  clearDraft: vi.fn(),
  flushQueuedDrafts: vi.fn(),
  loadDraft: vi.fn(() => null),
  queueDraftSave: vi.fn(),
}));

import { invalidateAnimation } from '@linear-anim/animations';
import { fetchAnimationSource, runBuild, saveAnimationSource } from '../api/saveApi';
import { DockProvider, useDock } from '../dock/DockProvider';
import { DEFAULT_DOCK } from '../dock/dockTypes';
import { loadDraft, queueDraftSave } from './draftStore';
import { HubProvider, useHub, useHubBrowse } from './HubProvider';

function withProviders(children: ReactNode) {
  return createElement(DockProvider, null, createElement(HubProvider, null, children));
}

describe('HubProvider editor source', () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;

  beforeEach(() => {
    window.history.replaceState(null, '', '/animation-hub');
    localStorage.clear();
    localStorage.setItem('animhub.selected', 'a');
    localStorage.setItem(
      'animhub.dock.v4',
      JSON.stringify({
        ...DEFAULT_DOCK,
        slots: { ...DEFAULT_DOCK.slots, main: { ...DEFAULT_DOCK.slots.main, active: 'editor' } },
      }),
    );
    vi.mocked(queueDraftSave).mockClear();
    vi.mocked(loadDraft).mockImplementation(() => null);
    vi.mocked(fetchAnimationSource).mockReset();
    vi.mocked(fetchAnimationSource).mockImplementation(async (_url, id) => ({
      meta: null,
      source: `source:${id}`,
      path: `${id}.ts`,
      revision: '1',
    }));
    vi.mocked(saveAnimationSource).mockClear();
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
  });

  it('never persists the previous animation source under a new selection', async () => {
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(latest.current?.source).toBe('source:a');
    expect(latest.current?.sourceReadOnly).toBe(false);

    vi.mocked(queueDraftSave).mockClear();
    await act(async () => {
      latest.current?.select('b');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(latest.current?.source).toBe('source:b');
    const bWrites = vi.mocked(queueDraftSave).mock.calls.filter(([id]) => id === 'b');
    expect(bWrites.length).toBeGreaterThan(0);
    expect(bWrites.every(([, buffer]) => buffer.source === 'source:b')).toBe(true);
  });

  it('does not rerender catalog panels for editor keystrokes', async () => {
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    let browseRenders = 0;
    function EditorProbe() {
      latest.current = useHub();
      return null;
    }
    function BrowseProbe() {
      useHubBrowse();
      browseRenders += 1;
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(
        withProviders([
          createElement(EditorProbe, { key: 'editor' }),
          createElement(BrowseProbe, { key: 'browse' }),
        ]),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(latest.current?.source).toBe('source:a');
    const beforeEdit = browseRenders;

    await act(async () => latest.current?.setSource('source:a edited'));
    expect(latest.current?.source).toBe('source:a edited');
    expect(browseRenders).toBe(beforeEdit);
  });

  it('loads editor source only when the editor is visible', async () => {
    localStorage.setItem('animhub.dock.v4', JSON.stringify(DEFAULT_DOCK));
    const latest: {
      hub: ReturnType<typeof useHub> | null;
      dock: ReturnType<typeof useDock> | null;
    } = { hub: null, dock: null };
    function Probe() {
      latest.hub = useHub();
      latest.dock = useDock();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(fetchAnimationSource).not.toHaveBeenCalled();

    await act(async () => {
      latest.hub?.select('b');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(fetchAnimationSource).not.toHaveBeenCalled();
    expect(latest.hub?.source).toBe('');
    expect(latest.hub?.dirty).toBe(false);
    await act(async () => {
      await latest.hub?.save();
    });
    expect(saveAnimationSource).not.toHaveBeenCalled();

    await act(async () => {
      latest.dock?.dispatch({ type: 'setActive', slot: 'main', panel: 'editor' });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(fetchAnimationSource).toHaveBeenCalledTimes(1);
    expect(fetchAnimationSource).toHaveBeenCalledWith(apiBase, 'b', expect.any(AbortSignal));
    expect(latest.hub?.source).toBe('source:b');
  });

  it('aborts an obsolete source request when the selection changes', async () => {
    let firstSignal: AbortSignal | undefined;
    vi.mocked(fetchAnimationSource).mockImplementation((_url, id, signal) => {
      if (id === 'a') {
        firstSignal = signal;
        return new Promise((resolve) => {
          signal?.addEventListener(
            'abort',
            () =>
              resolve({
                meta: null,
                source: 'late source:a',
                path: 'a.ts',
                revision: '1',
              }),
            { once: true },
          );
        });
      }
      return Promise.resolve({
        meta: null,
        source: `source:${id}`,
        path: `${id}.ts`,
        revision: '1',
      });
    });
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(firstSignal?.aborted).toBe(false);

    await act(async () => {
      latest.current?.select('b');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(firstSignal?.aborted).toBe(true);
    expect(latest.current?.source).toBe('source:b');
  });

  it('refreshes the selected preview after a source edit is saved', async () => {
    vi.mocked(saveAnimationSource).mockResolvedValueOnce({
      ok: true,
      path: 'a.ts',
      revision: '2',
    });
    vi.mocked(runBuild).mockResolvedValueOnce({
      ok: false,
      target: 'manifest',
      output: 'busy',
    });
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => latest.current?.setSource('source:a edited'));
    await act(async () => latest.current?.save());

    expect(saveAnimationSource).toHaveBeenCalledWith(apiBase, 'a', 'source:a edited', '1');
    expect(invalidateAnimation).toHaveBeenCalledWith('a');
    expect(latest.current?.previewNonce).toBe(1);
    expect(latest.current?.dirty).toBe(false);
  });

  it('reports a catalog refresh failure after a successful save as saved, not failed', async () => {
    vi.mocked(saveAnimationSource).mockResolvedValueOnce({ ok: true, path: 'a.ts', revision: '2' });
    vi.mocked(runBuild).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => latest.current?.setSource('source:a edited'));
    await act(async () => latest.current?.save());

    const messages = latest.current?.activity.map((entry) => entry.msg) ?? [];
    expect(messages.some((msg) => msg.startsWith('Save failed'))).toBe(false);
    expect(messages.at(-1)).toMatch(/^Saved on disk — catalog refresh failed/);
    expect(latest.current?.serverStatus).toBe('online');
    expect(latest.current?.dirty).toBe(false);
  });

  it('keeps edits typed during a save when the author switches away before it lands', async () => {
    let finishSave: (value: { ok: true; path: string; revision: string }) => void = () => {};
    vi.mocked(saveAnimationSource).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = resolve;
        }),
    );
    vi.mocked(runBuild).mockResolvedValueOnce({ ok: false, target: 'manifest', output: 'busy' });
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => latest.current?.setSource('source:a v1'));
    let saving: Promise<void> | undefined;
    act(() => {
      saving = latest.current?.save();
    });
    await act(async () => latest.current?.setSource('source:a v2'));
    await act(async () => {
      latest.current?.select('b');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      finishSave({ ok: true, path: 'a.ts', revision: '2' });
      await saving;
    });
    await act(async () => {
      latest.current?.select('a');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(latest.current?.source).toBe('source:a v2');
    expect(latest.current?.dirty).toBe(true);
  });

  it('never saves the placeholder shown when the source could not be fetched', async () => {
    vi.mocked(fetchAnimationSource).mockRejectedValue(new Error('500 Internal Server Error'));
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(latest.current?.source).toMatch(/^\/\/ Authoring is off/);
    expect(latest.current?.dirty).toBe(false);
    expect(latest.current?.sourceReadOnly).toBe(true);

    await act(async () => latest.current?.setSource('attempted edit while unavailable'));
    expect(latest.current?.source).toMatch(/^\/\/ Authoring is off/);
    expect(latest.current?.dirty).toBe(false);

    await act(async () => latest.current?.save());
    expect(saveAnimationSource).not.toHaveBeenCalled();
  });

  it('keeps the server online when it refuses a save with a conflict', async () => {
    vi.mocked(saveAnimationSource).mockRejectedValueOnce(
      new Error('409: another authoring write is in progress'),
    );
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => latest.current?.setSource('source:a edited'));
    await act(async () => latest.current?.save());

    expect(latest.current?.activity.at(-1)?.msg).toMatch(/^Save failed: Error: 409/);
    expect(latest.current?.serverStatus).toBe('online');
    expect(latest.current?.dirty).toBe(true);
  });

  async function mountProbe() {
    const latest: { current: ReturnType<typeof useHub> | null } = { current: null };
    function Probe() {
      latest.current = useHub();
      return null;
    }
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return latest;
  }

  it('saves a restored draft against its own revision when the file changed since', async () => {
    vi.mocked(loadDraft).mockImplementation((id) =>
      id === 'a'
        ? { source: 'my draft', saved: 'source:a old', path: 'a.ts', revision: '0', updatedAt: 1 }
        : null,
    );
    vi.mocked(saveAnimationSource).mockRejectedValueOnce(new Error('409: source changed on disk'));
    const latest = await mountProbe();
    expect(latest.current?.source).toBe('my draft');

    await act(async () => latest.current?.save());
    expect(saveAnimationSource).toHaveBeenCalledWith(apiBase, 'a', 'my draft', '0');
  });

  it.each(['0', null])(
    'keeps revision %s after a stale draft has already been restored',
    async (revision) => {
      vi.mocked(loadDraft).mockImplementation((id) =>
        id === 'a'
          ? { source: 'my draft', saved: 'source:a', path: 'a.ts', revision, updatedAt: 1 }
          : null,
      );
      const refusal = revision ? '409: source changed on disk' : '428: source revision required';
      vi.mocked(saveAnimationSource).mockRejectedValueOnce(new Error(refusal));
      const latest = await mountProbe();
      await act(async () => latest.current?.save());
      expect(saveAnimationSource).toHaveBeenCalledWith(apiBase, 'a', 'my draft', revision);
      expect(latest.current?.saveConflict).toBe(true);
    },
  );

  it('offers keep mine or take theirs after a stale-revision 409', async () => {
    vi.mocked(saveAnimationSource).mockRejectedValueOnce(new Error('409: source changed on disk'));
    const latest = await mountProbe();
    await act(async () => latest.current?.setSource('source:a edited'));
    vi.mocked(fetchAnimationSource).mockResolvedValueOnce({
      meta: null,
      source: 'source:a theirs',
      path: 'a.ts',
      revision: '2',
    });
    await act(async () => latest.current?.save());
    expect(latest.current?.saveConflict).toBe(true);
    expect(latest.current?.serverStatus).toBe('online');

    vi.mocked(saveAnimationSource).mockResolvedValueOnce({ ok: true, path: 'a.ts', revision: '3' });
    vi.mocked(runBuild).mockResolvedValueOnce({ ok: false, target: 'manifest', output: 'busy' });
    await act(async () => latest.current?.resolveConflict('mine'));
    expect(saveAnimationSource).toHaveBeenLastCalledWith(apiBase, 'a', 'source:a edited', '2');
    expect(latest.current?.saveConflict).toBe(false);
    expect(latest.current?.dirty).toBe(false);
  });

  it('takes the newer file on disk when the author picks theirs', async () => {
    vi.mocked(saveAnimationSource).mockRejectedValueOnce(new Error('409: source changed on disk'));
    const latest = await mountProbe();
    await act(async () => latest.current?.setSource('source:a edited'));
    vi.mocked(fetchAnimationSource).mockResolvedValueOnce({
      meta: null,
      source: 'source:a theirs',
      path: 'a.ts',
      revision: '2',
    });
    await act(async () => latest.current?.save());
    await act(async () => latest.current?.resolveConflict('theirs'));

    expect(latest.current?.source).toBe('source:a theirs');
    expect(latest.current?.dirty).toBe(false);
    expect(latest.current?.saveConflict).toBe(false);

    // The next edit saves against their revision, not the stale one.
    vi.mocked(saveAnimationSource).mockResolvedValueOnce({ ok: true, path: 'a.ts', revision: '3' });
    vi.mocked(runBuild).mockResolvedValueOnce({ ok: false, target: 'manifest', output: 'busy' });
    await act(async () => latest.current?.setSource('source:a theirs + mine'));
    await act(async () => latest.current?.save());
    expect(saveAnimationSource).toHaveBeenLastCalledWith(
      apiBase,
      'a',
      'source:a theirs + mine',
      '2',
    );
  });
});

describe('HubProvider links', () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;
  const latest: { current: ReturnType<typeof useHub> | null } = { current: null };

  function Probe() {
    latest.current = useHub();
    return null;
  }

  async function open(entry: string) {
    window.history.replaceState(null, '', entry);
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(withProviders(createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('animhub.selected', 'a');
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    window.history.replaceState(null, '', '/');
  });

  it('opens the search, tags and sort a link names, and writes changes back', async () => {
    await open('/animation-hub?q=B&tag=x&sort=title&keep=1');
    expect(latest.current?.filters.query).toBe('B');
    expect(latest.current?.filters.tags).toEqual(['x']);
    expect(latest.current?.filters.sort).toBe('title');
    expect(latest.current?.selectedId).toBe('a');

    await act(async () => latest.current?.setQuery(''));
    await act(async () => latest.current?.toggleTag('y'));
    await act(async () => latest.current?.setSort('tier'));
    const params = new URLSearchParams(window.location.search);
    expect(params.get('q')).toBeNull();
    expect(params.getAll('tag')).toEqual(['x', 'y']);
    expect(params.get('sort')).toBeNull();
    expect(params.get('keep')).toBe('1');
  });

  it('writes nothing for a bare link and adopts a link opened while the Hub shows', async () => {
    await open('/animation-hub');
    expect(window.location.search).toBe('');

    await act(async () => {
      window.history.pushState(null, '', '/animation-hub?q=A&tag=y');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(latest.current?.filters.query).toBe('A');
    expect(latest.current?.filters.tags).toEqual(['y']);
    expect(latest.current?.visible.map((animation) => animation.id)).toEqual([]);

    await act(async () => {
      window.history.pushState(null, '', '/animation-hub?q=A');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(latest.current?.visible.map((animation) => animation.id)).toEqual(['a']);
  });
});
