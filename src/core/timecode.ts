export const DEFAULT_FPS = 30;

function normalizeFps(fps: number): number {
  return Number.isFinite(fps) && fps > 0 ? Math.max(1, Math.round(fps)) : DEFAULT_FPS;
}

export function formatTimecode(seconds: number, fps: number = DEFAULT_FPS): string {
  const safeFps = normalizeFps(fps);
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalFrames = Math.floor(safeSeconds * safeFps + 1e-4);
  const frame = totalFrames % safeFps;
  const totalWholeSeconds = Math.floor(totalFrames / safeFps);
  const sec = totalWholeSeconds % 60;
  const totalMinutes = Math.floor(totalWholeSeconds / 60);
  const min = totalMinutes % 60;
  const hrs = Math.floor(totalMinutes / 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(min)}:${pad(sec)}.${pad(frame)}`;
  }
  return `${pad(min)}:${pad(sec)}.${pad(frame)}`;
}

export function formatCompactTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalSec = Math.floor(safe);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const hrs = Math.floor(totalMin / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(min)}:${pad(sec)}`;
  }
  return `${pad(min)}:${pad(sec)}`;
}

export function frameIndex(seconds: number, fps: number = DEFAULT_FPS): number {
  const safeFps = normalizeFps(fps);
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  return Math.floor(safeSeconds * safeFps + 1e-4);
}

export function stepFrame(
  current: number,
  deltaFrames: number,
  duration: number,
  fps: number = DEFAULT_FPS,
): number {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : DEFAULT_FPS;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeCurrent = Number.isFinite(current) && current > 0 ? current : 0;
  const next = safeCurrent + deltaFrames / safeFps;
  return Math.min(safeDuration, Math.max(0, Number(next.toFixed(6))));
}

export function sampleTimestamps(
  duration: number,
  count: number,
  startSec?: number,
  endSec?: number,
): number[] {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(count) || count <= 0) {
    return [];
  }
  const n = Math.floor(count);
  if (n <= 0) {
    return [];
  }

  const rawStart = startSec !== undefined && Number.isFinite(startSec) ? startSec : 0;
  const rawEnd = endSec !== undefined && Number.isFinite(endSec) ? endSec : duration;
  const start = Math.max(0, Math.min(duration, rawStart));
  const end = Math.max(start, Math.min(duration, rawEnd));
  const span = end - start;

  if (span <= 0) {
    return Array.from({ length: n }, () => Number(start.toFixed(4)));
  }

  // Place samples at the center of equal sub-intervals to skip black fade-in/out edges.
  return Array.from({ length: n }, (_, i) => {
    const t = start + (span * (i + 0.5)) / n;
    return Number(Math.min(duration, Math.max(0, t)).toFixed(4));
  });
}

export function sanitizeBasename(filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed) return 'video';
  const withoutExt = trimmed.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
  return slug || 'video';
}
