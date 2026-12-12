import { describe, expect, it } from 'vitest';
import {
  formatDiffCount,
  formatRelativeTime,
  normalizeLabelHexColor,
} from './pull-request-presentation';

describe('pull-request-presentation', () => {
  it('normalizes 3- and 6-char hex label colors and rejects invalid strings', () => {
    const hash = '#';
    expect(normalizeLabelHexColor('0052CC')).toBe(`${hash}0052cc`);
    expect(normalizeLabelHexColor(`${hash}0f8`)).toBe(`${hash}00ff88`);
    expect(normalizeLabelHexColor('not-a-color')).toBeUndefined();
    expect(normalizeLabelHexColor('')).toBeUndefined();
  });

  it('formats diff counts compactly', () => {
    expect(formatDiffCount(42)).toBe('42');
    expect(formatDiffCount(1250)).toBe('1.3k');
    expect(formatDiffCount(12_400)).toBe('12k');
  });

  it('formats relative timestamps', () => {
    const now = Date.parse('2026-12-12T12:00:00.000Z');
    expect(formatRelativeTime('2026-12-12T11:55:00.000Z', 'en-US', now)).toContain('5');
    expect(formatRelativeTime('invalid', 'en-US', now)).toBe('');
  });
});
