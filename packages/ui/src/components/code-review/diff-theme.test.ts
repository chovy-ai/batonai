import { describe, expect, it } from 'vitest';
import {
  DIFF_VIEW_UNSAFE_CSS,
  PREFERRED_HIGHLIGHTER,
  REPLACE_FILE_COUNTS_CSS,
  resolveDiffThemeName,
} from './diff-theme';
import { READABLE_LIGHT_THEME_NAME, readableOnLightCode } from './readable-syntax-theme';

describe('diff-theme', () => {
  it('resolves readable light and dark theme names and maps BatonAI CSS variables', () => {
    expect(resolveDiffThemeName('light')).toBe(READABLE_LIGHT_THEME_NAME);
    expect(resolveDiffThemeName('dark')).toBe('pierre-dark');
    expect(PREFERRED_HIGHLIGHTER).toBe('highlights');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('--baton-code-background');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('--baton-diff-addition');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('--baton-diff-deletion');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('[data-selected-line]::before');
    expect(REPLACE_FILE_COUNTS_CSS).toContain('[data-additions-count]');
  });

  it('darkens low-contrast light syntax colors while leaving dark colors unchanged', () => {
    // ui-ignore UI-COLOR-01: test fixture pale syntax color
    const pale = '#a8c7fa';
    const darkened = readableOnLightCode(pale);
    expect(darkened).not.toBe(pale);
    expect(darkened.startsWith('#')).toBe(true);
    // ui-ignore UI-COLOR-01: test fixture already-dark syntax color
    const dark = '#111111';
    expect(readableOnLightCode(dark)).toBe(dark);
  });
});
