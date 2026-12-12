import { describe, expect, it } from 'vitest';
import { DIFF_VIEW_UNSAFE_CSS, resolveDiffThemeName } from './diff-theme';

describe('diff-theme', () => {
  it('resolves light and dark theme names and maps BatonAI CSS variables', () => {
    expect(resolveDiffThemeName('light')).toBe('pierre-light');
    expect(resolveDiffThemeName('dark')).toBe('pierre-dark');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('--baton-code-background');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('--baton-diff-addition');
    expect(DIFF_VIEW_UNSAFE_CSS).toContain('--baton-diff-deletion');
  });
});
