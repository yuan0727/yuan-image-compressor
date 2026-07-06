import { describe, expect, it } from 'vitest';
import {
  buildOutputFileName,
  compressionRatio,
  formatBytes,
  parseTargetKb,
  resolveOutputMime,
  targetKbToBytes
} from '../src/lib/core/tool';

describe('image compressor core helpers', () => {
  it('parses common target KB inputs', () => {
    expect(parseTargetKb('100')).toBe(100);
    expect(parseTargetKb('100KB')).toBe(100);
    expect(parseTargetKb('500kb')).toBe(500);
    expect(parseTargetKb('20.4')).toBe(20);
  });

  it('rejects invalid target sizes', () => {
    expect(parseTargetKb('')).toBeNull();
    expect(parseTargetKb('abc')).toBeNull();
    expect(parseTargetKb('0')).toBeNull();
    expect(parseTargetKb('30000')).toBeNull();
  });

  it('converts KB to bytes', () => {
    expect(targetKbToBytes(100)).toBe(102400);
  });

  it('formats byte values for Chinese UI counters', () => {
    expect(formatBytes(600)).toBe('600 B');
    expect(formatBytes(20480)).toBe('20 KB');
    expect(formatBytes(1024 * 1024 * 1.5)).toBe('1.50 MB');
  });

  it('keeps image extensions aligned with output mime', () => {
    expect(buildOutputFileName('resume.png', 'image/jpeg', 100)).toBe('resume-compressed-100kb.jpg');
    expect(buildOutputFileName('avatar', 'image/webp', 20)).toBe('avatar-compressed-20kb.webp');
  });

  it('uses JPG as the automatic output for PNG photos', () => {
    expect(resolveOutputMime('auto', 'image/png')).toBe('image/jpeg');
    expect(resolveOutputMime('auto', 'image/webp')).toBe('image/webp');
    expect(resolveOutputMime('image/png', 'image/jpeg')).toBe('image/png');
  });

  it('calculates saved percentage', () => {
    expect(compressionRatio(1000, 250)).toBe(75);
  });
});
