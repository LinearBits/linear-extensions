// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useStudioScreenRecorder } from './useStudioScreenRecorder';

const createRecorder = vi.fn();

beforeEach(() => {
  createRecorder.mockReset();
  vi.stubGlobal('MediaRecorder', createRecorder);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function screenTrack() {
  const track = {
    readyState: 'live',
    stop: vi.fn(),
    getSettings: () => ({ displaySurface: 'browser' }),
  };
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
    getAudioTracks: () => [],
  } as unknown as MediaStream;
  return { track, stream };
}

test('coalesces start commands before the browser picker resolves', async () => {
  const choice = deferred<MediaStream>();
  const getDisplayMedia = vi.fn(() => choice.promise);
  const captureWindow = { navigator: { mediaDevices: { getDisplayMedia } } } as unknown as Window;
  const { result } = renderHook(() => useStudioScreenRecorder('Demo'));

  await act(async () => {
    const first = result.current.begin(captureWindow, false);
    await expect(result.current.begin(captureWindow, false)).resolves.toBe(false);
    expect(getDisplayMedia).toHaveBeenCalledOnce();
    choice.reject(new DOMException('Cancelled', 'NotAllowedError'));
    await expect(first).resolves.toBe(false);
  });

  expect(result.current.status).toBe('idle');
  expect(result.current.error).toBeNull();
});

test('recovers the captured video when the browser refuses to stop the recorder', async () => {
  const video = Object.assign(new EventTarget(), {
    readyState: 'live', stop: vi.fn(), getSettings: () => ({ displaySurface: 'browser' }),
  });
  const stream = { getTracks: () => [video], getVideoTracks: () => [video], getAudioTracks: () => [] };
  const recorder = Object.assign(new EventTarget(), {
    mimeType: 'video/webm', state: 'recording', start: vi.fn(), stop: vi.fn(() => {
      throw new DOMException('The recording can no longer stop normally', 'InvalidStateError');
    }),
  });
  vi.stubGlobal('MediaStream', class {});
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported() { return true; }
    constructor() { return recorder; }
  });
  const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:recovered-clip');
  const startDownload = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const captureWindow = { navigator: { mediaDevices: { getDisplayMedia: async () => stream } } } as unknown as Window;
  const { result, unmount } = renderHook(() => useStudioScreenRecorder('Demo'));

  await act(async () => { await expect(result.current.begin(captureWindow, false)).resolves.toBe(true); });
  recorder.dispatchEvent(Object.assign(new Event('dataavailable'), {
    data: new Blob(['already captured video'], { type: 'video/webm' }),
  }));
  act(() => result.current.stop());

  expect(result.current.status).toBe('ready');
  expect(result.current.hasClip).toBe(true);
  expect(video.stop).toHaveBeenCalledOnce();
  expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ size: 22 }));
  expect(startDownload).toHaveBeenCalledOnce();
  unmount();
  createObjectURL.mockRestore();
  startDownload.mockRestore();
});

test('releases capture if sharing ends while the prompter moves to another window', async () => {
  const { track, stream } = screenTrack();
  const getDisplayMedia = vi.fn(async () => stream);
  const captureWindow = { navigator: { mediaDevices: { getDisplayMedia } } } as unknown as Window;
  const { result } = renderHook(() => useStudioScreenRecorder('Demo'));

  await act(async () => {
    const started = await result.current.begin(captureWindow, false, () => {
      track.readyState = 'ended';
    });
    expect(started).toBe(false);
  });

  expect(createRecorder).not.toHaveBeenCalled();
  expect(track.stop).toHaveBeenCalledOnce();
  expect(result.current.error).toBe('The selected screen stopped sharing.');
});

test('releases screen sharing immediately on unmount while microphone access is pending', async () => {
  const display = screenTrack();
  const microphone = screenTrack();
  const permission = deferred<MediaStream>();
  const getDisplayMedia = vi.fn(async () => display.stream);
  const getUserMedia = vi.fn(() => permission.promise);
  const captureWindow = {
    navigator: { mediaDevices: { getDisplayMedia, getUserMedia } },
  } as unknown as Window;
  const { result, unmount } = renderHook(() => useStudioScreenRecorder('Demo'));
  let starting!: Promise<boolean>;

  await act(async () => {
    starting = result.current.begin(captureWindow, true);
  });
  expect(getUserMedia).toHaveBeenCalledOnce();
  unmount();
  expect(display.track.stop).toHaveBeenCalledOnce();

  permission.resolve(microphone.stream);
  await expect(starting).resolves.toBe(false);
  expect(microphone.track.stop).toHaveBeenCalledOnce();
});
