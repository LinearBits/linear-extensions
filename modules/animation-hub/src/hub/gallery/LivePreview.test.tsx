/** @vitest-environment happy-dom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ preview: null as unknown, loaded: null as unknown }));

vi.mock('../preview/PreviewProvider', () => ({ usePreviewSelection: () => state.preview }));
vi.mock('@linear-anim/animations', () => ({ loadAnimation: vi.fn(async () => state.loaded) }));

import { loadAnimation } from '@linear-anim/animations';
import { LivePreview } from './LivePreview';

const frame = { move: { type: 'STEP', note: '', caption: '' }, state: { label: 'first frame' } };
const View = ({ frame: shown }: { frame: typeof frame }) =>
  createElement('span', null, shown.state.label);

describe('LivePreview', () => {
  afterEach(() => {
    state.preview = null;
    state.loaded = null;
    vi.mocked(loadAnimation).mockClear();
    vi.unstubAllGlobals();
  });

  it('reuses the selected preview frame without recording a second sequence', () => {
    const record = vi.fn(() => [frame]);
    state.preview = {
      id: 'demo',
      loading: false,
      plugin: { meta: { id: 'demo' }, record, View },
      frames: [frame],
    };
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(createElement(LivePreview, { id: 'demo' })));

    expect(host.textContent).toContain('first frame');
    expect(record).not.toHaveBeenCalled();
    expect(loadAnimation).not.toHaveBeenCalled();

    act(() => root.unmount());
  });

  it('loads its own first frame when preview panels are hidden', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.stubGlobal('requestIdleCallback', undefined);
    const record = vi.fn(() => [frame]);
    state.preview = { id: 'demo', loading: false, plugin: null, frames: [] };
    state.loaded = { meta: { id: 'demo' }, inputs: [{ value: [] }], record, View };
    const host = document.createElement('div');
    const root = createRoot(host);
    await act(async () => {
      root.render(createElement(LivePreview, { id: 'demo' }));
      await Promise.resolve();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(loadAnimation).toHaveBeenCalledWith('demo');
    expect(record).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('first frame');

    act(() => root.unmount());
  });
});
