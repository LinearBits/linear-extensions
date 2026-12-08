/**
 * @vitest-environment happy-dom
 */
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const dockState = vi.hoisted(() => ({ visible: true, detailsOnly: false }));
const recordState = vi.hoisted(() => ({ current: null as ((input: unknown) => unknown) | null }));
const hubState = vi.hoisted(() => ({ previewNonce: 0 }));

vi.mock('../model/HubProvider', () => ({
  useHubBrowse: () => ({ selectedId: 'demo', previewNonce: hubState.previewNonce }),
}));

vi.mock('../dock/DockProvider', () => ({
  useDock: () => ({
    dock: {
      slots: {
        main: { active: 'gallery', collapsed: false },
        right: { active: 'details', collapsed: !dockState.visible && !dockState.detailsOnly },
        bottom: { active: 'preview', collapsed: !dockState.visible },
      },
    },
  }),
}));

vi.mock('@linear-anim/animations', () => ({
  loadAnimation: vi.fn(async () => ({
    meta: { id: 'demo', title: 'Demo', difficulty: 'Easy', tags: [], summary: '' },
    inputs: [{ id: 'a', label: 'A', value: [1, 2] }],
    record: (input: unknown) => {
      if (recordState.current) return recordState.current(input);
      throw new Error('record boom');
    },
    View: () => null,
  })),
}));

import { loadAnimation } from '@linear-anim/animations';
import { MAX_EFFECT_FRAMES } from '@linear-anim/runtime/core/recordFrames';
import { PreviewProvider, usePreview, usePreviewSelection } from './PreviewProvider';

describe('PreviewProvider', () => {
  afterEach(() => {
    dockState.visible = true;
    dockState.detailsOnly = false;
    recordState.current = null;
    hubState.previewNonce = 0;
    vi.mocked(loadAnimation).mockClear();
    document.body.innerHTML = '';
  });

  it('surfaces record() errors instead of pretending there are no frames', async () => {
    const latest: { current: { error: string | null; frames: unknown[] } | null } = {
      current: null,
    };
    function Probe() {
      const preview = usePreview();
      useEffect(() => {
        latest.current = preview;
      });
      latest.current = preview;
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    let root: Root | null = createRoot(host);
    await act(async () => {
      root!.render(createElement(PreviewProvider, null, createElement(Probe)));
      await Promise.resolve();
      await Promise.resolve();
    });

    // Allow load + record memo to settle
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(latest.current?.error).toMatch(/record boom/);
    expect(latest.current?.frames).toEqual([]);

    act(() => root?.unmount());
    root = null;
    host.remove();
  });

  it('releases frames while preview consumers are collapsed and reloads on reopen', async () => {
    dockState.visible = false;
    const latest: { current: ReturnType<typeof usePreview> | null } = { current: null };
    function Probe() {
      latest.current = usePreview();
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await Promise.resolve();
    });
    expect(loadAnimation).not.toHaveBeenCalled();
    expect(latest.current?.frames).toEqual([]);

    dockState.visible = true;
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(loadAnimation).toHaveBeenCalledTimes(1);
    expect(latest.current?.error).toMatch(/record boom/);

    dockState.visible = false;
    act(() => root.render(createElement(PreviewProvider, null, createElement(Probe))));
    expect(latest.current?.plugin).toBeNull();
    expect(latest.current?.frames).toEqual([]);
    expect(latest.current?.error).toBeNull();

    act(() => root.unmount());
    host.remove();
  });

  it('does not load a plugin for the metadata-only Details panel', async () => {
    dockState.visible = false;
    dockState.detailsOnly = true;
    const latest: { current: ReturnType<typeof usePreview> | null } = { current: null };
    function Probe() {
      latest.current = usePreview();
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(loadAnimation).not.toHaveBeenCalled();
    expect(latest.current?.plugin).toBeNull();

    dockState.visible = true;
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(loadAnimation).toHaveBeenCalledTimes(1);
    expect(latest.current?.plugin).not.toBeNull();

    dockState.visible = false;
    act(() => root.render(createElement(PreviewProvider, null, createElement(Probe))));
    expect(latest.current?.plugin).toBeNull();
    expect(latest.current?.frames).toEqual([]);

    act(() => root.unmount());
    host.remove();
  });

  it('bounds the Hub player to the workspace frame limit', async () => {
    recordState.current = () =>
      Array.from({ length: MAX_EFFECT_FRAMES + 25 }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: '' },
        state: { i },
      }));
    let frames: unknown[] = [];
    function Probe() {
      frames = usePreview().frames;
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(frames).toHaveLength(MAX_EFFECT_FRAMES);

    act(() => root.unmount());
    host.remove();
  });

  it('does not re-render selection-only consumers when the player steps', async () => {
    recordState.current = () =>
      Array.from({ length: 5 }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: '' },
        state: { i },
      }));
    let player: ReturnType<typeof usePreview>['player'] | null = null;
    let selectionRenders = 0;
    function PlayerProbe() {
      player = usePreview().player;
      return null;
    }
    function CardProbe() {
      usePreviewSelection();
      selectionRenders += 1;
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        createElement(PreviewProvider, null, createElement(PlayerProbe), createElement(CardProbe)),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const settled = selectionRenders;
    act(() => player!.next());
    act(() => player!.next());
    expect(player!.index).toBe(2);
    expect(selectionRenders).toBe(settled);

    act(() => root.unmount());
    host.remove();
  });

  it('does not autoplay the selection when reduced motion is requested', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    recordState.current = () =>
      Array.from({ length: 5 }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: '' },
        state: { i },
      }));
    let played = false;
    function Probe() {
      const { isPlaying } = usePreview().player;
      played ||= isPlaying;
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // The autoplay timer is armed once the frames land; give it time to fire.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(played).toBe(false);

    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it('offers a retry after the plugin fails to load, and only then', async () => {
    const plugin = {
      meta: { id: 'demo', title: 'Demo', difficulty: 'Easy', tags: [], summary: '' },
      inputs: [{ id: 'a', label: 'A', value: [1, 2] }],
      record: () => [{ move: { type: 'STEP', note: '', caption: '' }, state: {} }],
      View: () => null,
    };
    vi.mocked(loadAnimation)
      .mockRejectedValueOnce(new Error('remote offline'))
      .mockResolvedValueOnce(plugin as never);
    const latest: { current: ReturnType<typeof usePreview> | null } = { current: null };
    function Probe() {
      latest.current = usePreview();
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(latest.current?.error).toMatch(/remote offline/);
    expect(latest.current?.retry).toBeTypeOf('function');

    await act(async () => {
      latest.current?.retry?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(loadAnimation).toHaveBeenCalledTimes(2);
    expect(latest.current?.error).toBeNull();
    expect(latest.current?.plugin).not.toBeNull();
    expect(latest.current?.retry).toBeNull();

    act(() => root.unmount());
    host.remove();
  });

  it('keeps the chosen sample input when the same animation reloads after a save', async () => {
    const plugin = {
      meta: { id: 'demo', title: 'Demo', difficulty: 'Easy', tags: [], summary: '' },
      inputs: [
        { id: 'a', label: 'A', value: [1, 2] },
        { id: 'b', label: 'B', value: [3, 4] },
      ],
      record: () => [{ move: { type: 'STEP', note: '', caption: '' }, state: {} }],
      View: () => null,
    };
    vi.mocked(loadAnimation)
      .mockResolvedValueOnce(plugin as never)
      .mockResolvedValueOnce(plugin as never);
    const latest: { current: ReturnType<typeof usePreview> | null } = { current: null };
    function Probe() {
      latest.current = usePreview();
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    act(() => latest.current?.setInputIdx(1));
    expect(latest.current?.inputIdx).toBe(1);

    hubState.previewNonce = 1;
    await act(async () => {
      root.render(createElement(PreviewProvider, null, createElement(Probe)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(loadAnimation).toHaveBeenCalledTimes(2);
    expect(latest.current?.plugin).not.toBeNull();
    expect(latest.current?.inputIdx).toBe(1);

    act(() => root.unmount());
    host.remove();
  });
});
