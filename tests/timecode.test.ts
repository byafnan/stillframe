import { describe, expect, it } from 'vitest';
import {
  formatCompactTime,
  formatTimecode,
  frameIndex,
  sampleTimestamps,
  sanitizeBasename,
  stepFrame,
} from '../src/core/timecode';

describe('formatTimecode', () => {
  it('formats zero and sub-minute values', () => {
    expect(formatTimecode(0, 30)).toBe('00:00.00');
    expect(formatTimecode(1.5, 30)).toBe('00:01.15');
    expect(formatTimecode(65.2, 30)).toBe('01:05.06');
  });

  it('switches to HH:MM:SS.ff at one hour or more', () => {
    expect(formatTimecode(3661.5, 30)).toBe('01:01:01.15');
  });

  it('clamps invalid, negative, and tiny fps inputs safely', () => {
    expect(formatTimecode(-5, 30)).toBe('00:00.00');
    expect(formatTimecode(Number.NaN, 30)).toBe('00:00.00');
    expect(formatTimecode(Number.POSITIVE_INFINITY, 30)).toBe('00:00.00');
    expect(formatTimecode(2, 0.4)).toBe('00:02.00');
    expect(formatTimecode(2, 0)).toBe('00:02.00');
    expect(formatTimecode(2, -24)).toBe('00:02.00');
  });

  it('handles rollover boundaries cleanly', () => {
    expect(formatTimecode(59.9999999, 30)).toBe('01:00.00');
    expect(formatTimecode(3599.9999999, 30)).toBe('01:00:00.00');
    expect(formatTimecode(1 / 3, 30)).toBe('00:00.10');
  });
});

describe('formatCompactTime', () => {
  it('formats mm:ss, h:mm:ss, and invalid values', () => {
    expect(formatCompactTime(3.9)).toBe('00:03');
    expect(formatCompactTime(59.999)).toBe('00:59');
    expect(formatCompactTime(60)).toBe('01:00');
    expect(formatCompactTime(125)).toBe('02:05');
    expect(formatCompactTime(3599.9)).toBe('59:59');
    expect(formatCompactTime(3600)).toBe('1:00:00');
    expect(formatCompactTime(3723)).toBe('1:02:03');
    expect(formatCompactTime(-5)).toBe('00:00');
    expect(formatCompactTime(Number.NaN)).toBe('00:00');
  });
});

describe('frameIndex & stepFrame', () => {
  it('computes frame index cleanly and matches formatTimecode rounding', () => {
    expect(frameIndex(0, 30)).toBe(0);
    expect(frameIndex(1, 30)).toBe(30);
    expect(frameIndex(29 / 30, 30)).toBe(29);
    expect(frameIndex(-2, 30)).toBe(0);
    expect(frameIndex(1, 0.4)).toBe(1);
    expect(frameIndex(1, 29.97)).toBe(30);
  });

  it('steps forward and back while clamping to duration without drift', () => {
    expect(stepFrame(0, 1, 10, 30)).toBeCloseTo(1 / 30, 5);
    expect(stepFrame(0, -1, 10, 30)).toBe(0);
    expect(stepFrame(9.99, 10, 10, 30)).toBe(10);
    expect(stepFrame(Number.NaN, 1, 10, 30)).toBeCloseTo(1 / 30, 5);
    expect(stepFrame(5, 1, 0, 30)).toBe(0);

    let t = 0;
    for (let i = 0; i < 30; i++) {
      t = stepFrame(t, 1, 10, 30);
    }
    expect(t).toBeCloseTo(1, 4);
  });
});

describe('sampleTimestamps', () => {
  it('returns evenly spaced interior timestamps', () => {
    expect(sampleTimestamps(10, 4)).toEqual([1.25, 3.75, 6.25, 8.75]);
    expect(sampleTimestamps(10, 1)).toEqual([5]);
  });

  it('respects custom and clamped trim points', () => {
    expect(sampleTimestamps(20, 2, 4, 12)).toEqual([6, 10]);
    expect(sampleTimestamps(10, 2, -5, 25)).toEqual([2.5, 7.5]);
    // Inverted trim collapses cleanly to clamped start
    expect(sampleTimestamps(10, 2, 8, 2)).toEqual([8, 8]);
  });

  it('handles empty, fractional, and zero-span inputs', () => {
    expect(sampleTimestamps(0, 4)).toEqual([]);
    expect(sampleTimestamps(10, 0)).toEqual([]);
    expect(sampleTimestamps(10, 0.5)).toEqual([]);
    expect(sampleTimestamps(10, 3.9)).toHaveLength(3);
    expect(sampleTimestamps(10, 3, 5, 5)).toEqual([5, 5, 5]);
  });
});

describe('sanitizeBasename', () => {
  it('strips extension, normalizes unsafe chars, and trims trailing hyphens after slice', () => {
    expect(sanitizeBasename('My Clip (Final).mp4')).toBe('my-clip-final');
    expect(sanitizeBasename('../../etc/passwd.webm')).toBe('etc-passwd');
    expect(sanitizeBasename('clip.v2.final.mp4')).toBe('clip-v2-final');
    expect(sanitizeBasename('.gitignore')).toBe('video');
    expect(sanitizeBasename('   .mp4')).toBe('video');
    expect(sanitizeBasename('***')).toBe('video');
    expect(sanitizeBasename('')).toBe('video');

    const longName = `${'a'.repeat(63)}-extra-words.mp4`;
    const slug = sanitizeBasename(longName);
    expect(slug.length).toBeLessThanOrEqual(64);
    expect(slug.endsWith('-')).toBe(false);
  });
});
