/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const preview = vi.hoisted(() => ({
  crash: false,
  error: null as string | null,
  retry: vi.fn(),
}));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
vi.mock('./PreviewProvider', () => {
  const frame = { move: { caption: 'Compare 2 and 7', note: '' }, state: {} };
  function View() {
    if (preview.crash) throw new Error('view crashed');
    return <p>frame view</p>;
  }
  return {
    usePreview: () => ({
      id: 'two-sum',
      previewNonce: 0,
      plugin: { View, meta: { static: false } },
      loading: false,
      error: preview.error,
      retry: preview.error ? preview.retry : null,
      inputs: [{ id: 'a', label: 'Small' }],
      inputIdx: 0,
      setInputIdx: vi.fn(),
      frames: [frame, frame, frame],
      frame,
      player: {
        index: 0,
        isPlaying: false,
        speed: 1,
        prev: vi.fn(),
        next: vi.fn(),
        togglePlay: vi.fn(),
        goTo: vi.fn(),
        setSpeed: vi.fn(),
      },
    }),
  };
});

import { PreviewStage } from './PreviewStage';

beforeEach(() => {
  localStorage.clear();
  preview.crash = false;
  preview.error = null;
  preview.retry.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PreviewStage', () => {
  it('plays the selected animation with its caption and playback controls', () => {
    render(<PreviewStage />);
    expect(screen.getByText('frame view')).toBeTruthy();
    expect(screen.getByText('Compare 2 and 7')).toBeTruthy();
    const scrubber = screen.getByRole('slider', { name: 'Frame scrubber' });
    expect(scrubber.getAttribute('aria-valuetext')).toBe('Frame 1 of 3');
  });

  it('keeps playback usable when the animation view crashes', () => {
    preview.crash = true;
    render(<PreviewStage />);
    expect(screen.getByRole('alert').textContent).toContain('Could not show this animation.');
    expect(screen.getByRole('group', { name: 'Playback' })).toBeTruthy();
  });

  it('offers a retry when the plugin failed to load', async () => {
    preview.error = 'Failed to fetch';
    render(<PreviewStage />);
    expect(screen.getByText('Could not load preview')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    expect(preview.retry).toHaveBeenCalled();
  });
});
