import { describe, expect, it, vi } from 'vitest';
import {
  buildExportFilename,
  canvasToBlob,
  copyCanvasToClipboard,
  formatToExtension,
  formatToMime,
  type ExportFormat,
} from '../src/core/exporter';

describe('exporter helpers', () => {
  it('maps formats to mime types and file extensions with safe defaults', () => {
    expect(formatToMime('png')).toBe('image/png');
    expect(formatToMime('webp')).toBe('image/webp');
    expect(formatToMime('jpeg')).toBe('image/jpeg');

    expect(formatToExtension('png')).toBe('png');
    expect(formatToExtension('webp')).toBe('webp');
    expect(formatToExtension('jpeg')).toBe('jpg');
    expect(formatToExtension('unknown' as ExportFormat)).toBe('png');
  });

  it('builds safe filenames for frames and contact sheets', () => {
    expect(buildExportFilename('Demo Clip.mp4', 'frame', '00:01.15', 'png')).toBe(
      'demo-clip-frame-00-01-15.png',
    );
    expect(buildExportFilename('Screen Recording.mov', 'sheet', '3×3', 'jpeg')).toBe(
      'screen-recording-sheet-3-3.jpg',
    );
    expect(buildExportFilename('   ', 'frame', '!!!', 'webp')).toBe(
      'video-frame-00-00-00.webp',
    );
    expect(buildExportFilename('Demo.mp4', 'sheet', '!!!', 'png')).toBe(
      'demo-sheet-grid.png',
    );
  });

  it('forwards quality only for lossy formats and rejects null blobs', async () => {
    const mockCanvas = {
      toBlob: vi.fn((cb: BlobCallback, _mime?: string, _q?: number) => {
        cb(new Blob(['ok'], { type: 'image/png' }));
      }),
    } as unknown as HTMLCanvasElement;

    await canvasToBlob(mockCanvas, 'image/png', 0.5);
    expect(mockCanvas.toBlob).toHaveBeenLastCalledWith(expect.any(Function), 'image/png', undefined);

    await canvasToBlob(mockCanvas, 'image/webp');
    expect(mockCanvas.toBlob).toHaveBeenLastCalledWith(expect.any(Function), 'image/webp', 0.92);

    const failCanvas = {
      toBlob: (cb: BlobCallback) => cb(null),
    } as unknown as HTMLCanvasElement;
    await expect(canvasToBlob(failCanvas, 'image/jpeg')).rejects.toThrow(/image\/jpeg/);
  });

  it('returns false gracefully when clipboard API is missing', async () => {
    const mockCanvas = {
      toBlob: (cb: BlobCallback) => cb(new Blob(['ok'], { type: 'image/png' })),
    } as unknown as HTMLCanvasElement;
    expect(await copyCanvasToClipboard(mockCanvas)).toBe(false);
  });
});
