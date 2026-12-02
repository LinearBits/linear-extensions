import { useCallback, useEffect, useRef, useState } from 'react';

type RecorderStatus = 'idle' | 'choosing' | 'recording' | 'paused' | 'saving' | 'ready';
type DisplaySurface = 'browser' | 'window' | 'monitor' | null;

interface RecordingSession {
  recorder: MediaRecorder;
  finish: () => void;
}

interface RecordedClip {
  url: string;
  fileName: string;
}

function stopTracks(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

function recordingFileName(blob: Blob, title: string): string {
  const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const safeTitle =
    title
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'recording';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${safeTitle}-${stamp}.${extension}`;
}

function saveRecording(clip: RecordedClip): void {
  const link = document.createElement('a');
  link.href = clip.url;
  link.download = clip.fileName;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
  }
}

// A download started from this URL may still be reading it, so the release waits.
function releaseClipUrl(url: string): void {
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function useStudioScreenRecorder(title: string) {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [surface, setSurface] = useState<DisplaySurface>(null);
  const [error, setError] = useState<string | null>(null);
  const [clip, setClipState] = useState<RecordedClip | null>(null);
  const clipRef = useRef<RecordedClip | null>(null);
  const sessionRef = useRef<RecordingSession | null>(null);
  const captureSetupRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const startedAtRef = useRef(0);
  const pausedAtRef = useRef(0);
  const pausedMsRef = useRef(0);

  const setClip = useCallback((next: RecordedClip | null) => {
    if (clipRef.current && clipRef.current.url !== next?.url) releaseClipUrl(clipRef.current.url);
    clipRef.current = next;
    setClipState(next);
  }, []);

  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.recorder.state === 'inactive') return;
    if (mountedRef.current) setStatus('saving');
    try {
      session.recorder.stop();
    } catch {
      session.finish();
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      captureSetupRef.current?.abort();
      stop();
      if (clipRef.current) releaseClipUrl(clipRef.current.url);
      clipRef.current = null;
    };
  }, [stop]);

  useEffect(() => {
    if (status !== 'recording') return;
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAtRef.current - pausedMsRef.current) / 1000);
      setElapsed(seconds);
    }, 250);
    return () => window.clearInterval(timer);
  }, [status]);

  const begin = useCallback(
    async (
      captureWindow: Window,
      includeMicrophone: boolean,
      onSourceReady?: (surface: DisplaySurface) => Promise<void> | void,
    ) => {
      if (!mountedRef.current || captureSetupRef.current || sessionRef.current) return false;
      if (
        !captureWindow.navigator.mediaDevices?.getDisplayMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setError('Screen recording is unavailable in this browser.');
        return false;
      }
      const setup = new AbortController();
      captureSetupRef.current = setup;
      setError(null);
      setStatus('choosing');
      let display: MediaStream | null = null;
      let microphone: MediaStream | null = null;
      let audioContext: AudioContext | null = null;
      let requestingMicrophone = false;
      const releaseSetup = () => {
        stopTracks(display);
        stopTracks(microphone);
        void audioContext?.close().catch(() => undefined);
        display = null;
        microphone = null;
        audioContext = null;
      };
      setup.signal.addEventListener('abort', releaseSetup, { once: true });
      try {
        display = await captureWindow.navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        if (setup.signal.aborted) {
          releaseSetup();
          return false;
        }
        if (includeMicrophone) {
          requestingMicrophone = true;
          microphone = await captureWindow.navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          requestingMicrophone = false;
        }
        if (setup.signal.aborted) {
          releaseSetup();
          return false;
        }
        const video = display.getVideoTracks()[0];
        if (!video || video.readyState === 'ended')
          throw new Error('The selected screen stopped sharing.');
        const displaySurface =
          (video.getSettings().displaySurface as DisplaySurface | undefined) ?? null;

        const audioTracks = [...display.getAudioTracks(), ...(microphone?.getAudioTracks() ?? [])];
        const tracks: MediaStreamTrack[] = [video];
        if (audioTracks.length === 1) tracks.push(audioTracks[0]!);
        if (audioTracks.length > 1) {
          const AudioContextClass =
            (captureWindow as Window & { AudioContext?: typeof AudioContext }).AudioContext ??
            AudioContext;
          audioContext = new AudioContextClass();
          const destination = audioContext.createMediaStreamDestination();
          for (const track of audioTracks) {
            audioContext.createMediaStreamSource(new MediaStream([track])).connect(destination);
          }
          tracks.push(...destination.stream.getAudioTracks());
        }
        await onSourceReady?.(displaySurface);
        if (setup.signal.aborted) {
          releaseSetup();
          return false;
        }
        if (display.getVideoTracks()[0]?.readyState !== 'live') {
          throw new Error('The selected screen stopped sharing.');
        }

        const mimeType = [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ].find((type) => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(
          new MediaStream(tracks),
          mimeType ? { mimeType } : undefined,
        );
        const chunks: Blob[] = [];
        const capturedDisplay = display;
        const capturedMicrophone = microphone;
        const capturedAudioContext = audioContext;
        recorder.addEventListener('dataavailable', (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        });
        const finish = () => {
          if (sessionRef.current?.recorder !== recorder) return;
          sessionRef.current = null;
          stopTracks(capturedDisplay);
          stopTracks(capturedMicrophone);
          void capturedAudioContext?.close().catch(() => undefined);
          if (chunks.length === 0) {
            if (mountedRef.current) {
              setError('No video was captured. Try recording again.');
              setStatus('idle');
            }
            return;
          }
          const result = new Blob(chunks, {
            type: recorder.mimeType || chunks[0]?.type || 'video/webm',
          });
          chunks.length = 0;
          const recorded = {
            url: URL.createObjectURL(result),
            fileName: recordingFileName(result, title),
          };
          if (mountedRef.current) {
            setClip(recorded);
            setStatus('ready');
          } else {
            releaseClipUrl(recorded.url);
          }
          try {
            saveRecording(recorded);
          } catch {
            if (mountedRef.current) setError('Automatic save failed. Use Save recording again.');
          }
        };
        recorder.addEventListener('stop', finish, { once: true });
        recorder.addEventListener('error', () => {
          if (mountedRef.current)
            setError('Recording stopped unexpectedly. The captured part will be saved.');
        });
        video.addEventListener('ended', stop, { once: true });
        recorder.start(1000);
        sessionRef.current = { recorder, finish };
        startedAtRef.current = Date.now();
        pausedAtRef.current = 0;
        pausedMsRef.current = 0;
        setElapsed(0);
        setSurface(displaySurface);
        setClip(null);
        setStatus('recording');
        return true;
      } catch (cause) {
        releaseSetup();
        if (setup.signal.aborted) return false;
        setStatus('idle');
        if (
          cause instanceof DOMException &&
          cause.name === 'NotAllowedError' &&
          !requestingMicrophone
        )
          return false;
        setError(
          cause instanceof DOMException && cause.name === 'InvalidStateError'
            ? 'Chrome blocked capture from this window. Dock, start recording, then pop out.'
            : requestingMicrophone
              ? 'Microphone access failed. Turn off Mic and try again.'
              : cause instanceof Error
                ? cause.message
                : 'Screen recording could not start. Try again.',
        );
        return false;
      } finally {
        setup.signal.removeEventListener('abort', releaseSetup);
        captureSetupRef.current = null;
      }
    },
    [setClip, stop, title],
  );

  const pause = useCallback(() => {
    const recorder = sessionRef.current?.recorder;
    if (!recorder || recorder.state !== 'recording') return;
    recorder.pause();
    pausedAtRef.current = Date.now();
    setStatus('paused');
  }, []);

  const resume = useCallback(() => {
    const recorder = sessionRef.current?.recorder;
    if (!recorder || recorder.state !== 'paused') return;
    recorder.resume();
    pausedMsRef.current += Date.now() - pausedAtRef.current;
    pausedAtRef.current = 0;
    setStatus('recording');
  }, []);

  const download = useCallback(() => {
    if (!clip) return;
    try {
      saveRecording(clip);
      setError(null);
    } catch {
      setError('Could not save this recording. Try again.');
    }
  }, [clip]);

  /** The take only lives in memory until the presenter says it is saved. */
  const dismissClip = useCallback(() => {
    setClip(null);
    setStatus((current) => (current === 'ready' ? 'idle' : current));
  }, [setClip]);

  return {
    status,
    elapsed,
    surface,
    error,
    hasClip: Boolean(clip),
    supported:
      typeof MediaRecorder !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getDisplayMedia),
    begin,
    pause,
    resume,
    stop,
    download,
    dismissClip,
  };
}
