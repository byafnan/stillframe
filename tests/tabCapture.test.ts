import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCaptureFilename,
  isTabCaptureSupported,
  MAX_CAPTURE_SECONDS,
} from '../src/core/tabCapture';

describe('tabCapture helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('caps recording duration at 30 seconds', () => {
    expect(MAX_CAPTURE_SECONDS).toBe(30);
  });

  it('builds a timestamped WebM capture filename', () => {
    const dt = new Date(2026, 11, 21, 9, 5, 7);
    expect(buildCaptureFilename(dt)).toBe('tab-capture-090507.webm');
  });

  it('reports unsupported when display media or MediaRecorder is absent', () => {
    expect(isTabCaptureSupported()).toBe(false);
  });

  it('reports supported when getDisplayMedia and MediaRecorder WebM are available', () => {
    vi.stubGlobal('MediaRecorder', {
      isTypeSupported: (mime: string) => mime === 'video/webm;codecs=vp8',
    });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getDisplayMedia: vi.fn(),
      },
    });
    expect(isTabCaptureSupported()).toBe(true);
  });
});
