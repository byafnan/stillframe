import { sanitizeBasename } from './timecode';

export type ExportFormat = 'png' | 'webp' | 'jpeg';

export function formatToMime(format: ExportFormat): 'image/png' | 'image/webp' | 'image/jpeg' {
  if (format === 'webp') return 'image/webp';
  if (format === 'jpeg') return 'image/jpeg';
  return 'image/png';
}

export function formatToExtension(format: ExportFormat): 'png' | 'webp' | 'jpg' {
  if (format === 'jpeg') return 'jpg';
  if (format === 'webp') return 'webp';
  return 'png';
}

export function buildExportFilename(
  sourceName: string,
  kind: 'frame' | 'sheet',
  detail: string,
  format: ExportFormat,
): string {
  const base = sanitizeBasename(sourceName);
  const cleanDetail = detail
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const ext = formatToExtension(format);
  if (kind === 'sheet') {
    return `${base}-sheet-${cleanDetail || 'grid'}.${ext}`;
  }
  return `${base}-frame-${cleanDetail || '00-00-00'}.${ext}`;
}

export function captureFrameCanvas(video: HTMLVideoElement): HTMLCanvasElement {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error('Video dimensions are not ready yet.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/webp' | 'image/jpeg',
  quality: number = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode image as ${mime}.`));
          return;
        }
        resolve(blob);
      },
      mime,
      mime === 'image/png' ? undefined : quality,
    );
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyCanvasToClipboard(canvas: HTMLCanvasElement): Promise<boolean> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    return false;
  }
  try {
    const blob = await canvasToBlob(canvas, 'image/png');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
