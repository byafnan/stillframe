export const MAX_CAPTURE_SECONDS = 30;

export function pickCaptureMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return null;
}

export function isTabCaptureSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    pickCaptureMime() !== null
  );
}

export function buildCaptureFilename(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `tab-capture-${stamp}.webm`;
}

export async function requestTabStream(): Promise<MediaStream> {
  return navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 30, max: 60 } },
    audio: false,
  });
}

export interface TabRecorderHandle {
  stop: () => void;
  cancel: () => void;
  isRecording: () => boolean;
}

export function createTabRecorder(
  stream: MediaStream,
  onTick: (elapsedSeconds: number) => void,
  onFinish: (blob: Blob) => void,
  onError: (message: string) => void,
): TabRecorderHandle {
  const mime = pickCaptureMime();
  if (!mime) {
    throw new Error('This browser cannot record WebM clips.');
  }

  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 4_000_000,
  });
  const chunks: BlobPart[] = [];
  let timer = 0;
  let elapsed = 0;
  let cancelled = false;
  let finished = false;

  const stopTracksAndTimer = () => {
    window.clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
  };

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.onerror = () => {
    if (finished) return;
    finished = true;
    stopTracksAndTimer();
    if (!cancelled) {
      onError('Tab recording stopped unexpectedly.');
    }
  };

  recorder.onstop = () => {
    if (finished) return;
    finished = true;
    stopTracksAndTimer();
    if (cancelled) return;
    const blob = new Blob(chunks, { type: 'video/webm' });
    if (blob.size === 0) {
      onError('No video data was captured.');
      return;
    }
    onFinish(blob);
  };

  try {
    recorder.start(250);
  } catch {
    finished = true;
    stopTracksAndTimer();
    throw new Error('Could not start tab recording.');
  }

  onTick(0);
  timer = window.setInterval(() => {
    elapsed += 1;
    onTick(Math.min(MAX_CAPTURE_SECONDS, elapsed));
    if (elapsed >= MAX_CAPTURE_SECONDS && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, 1000);

  return {
    stop() {
      window.clearInterval(timer);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    },
    cancel() {
      cancelled = true;
      window.clearInterval(timer);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
    isRecording() {
      return recorder.state === 'recording';
    },
  };
}
