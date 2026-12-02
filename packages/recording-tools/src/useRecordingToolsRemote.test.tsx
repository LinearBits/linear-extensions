/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECORDING_TOOLS_COMMAND_EVENT, useRecordingToolsRemote } from './useRecordingToolsRemote';

describe('recording tools site bridge', () => {
  afterEach(() => vi.restoreAllMocks());

  it('routes pop-out controls to the active website and returns to local tools when it closes', () => {
    const posted = vi.spyOn(window, 'postMessage');
    const localCommand = vi.fn();
    window.addEventListener(RECORDING_TOOLS_COMMAND_EVENT, localCommand);
    const { result, unmount } = renderHook(() => useRecordingToolsRemote(true, true));
    const snapshot = {
      open: true,
      tool: 'highlight',
      color: '#ffe66d',
      marks: 2,
      zoomScale: null,
      spotlight: false,
      canUndo: true,
      canRedo: false,
    };

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: location.origin,
          data: {
            source: 'linearbits-capture-extension',
            id: 1,
            ok: true,
            target: 'example.com',
            snapshot,
          },
        }),
      );
    });
    expect(result.current.target).toBe('example.com');
    expect(result.current.snapshot?.canUndo).toBe(true);
    act(() => result.current.send({ type: 'undo' }));
    expect(posted).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'linearbits-capture-app',
        type: 'command',
        command: { type: 'undo' },
      }),
      location.origin,
    );
    expect(localCommand).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: location.origin,
          data: { source: 'linearbits-capture-extension', id: 3, ok: false },
        }),
      );
    });
    expect(result.current.target).toBeNull();
    act(() => result.current.send({ type: 'redo' }));
    expect(localCommand).toHaveBeenCalledOnce();
    unmount();
    window.removeEventListener(RECORDING_TOOLS_COMMAND_EVENT, localCommand);
  });
});
