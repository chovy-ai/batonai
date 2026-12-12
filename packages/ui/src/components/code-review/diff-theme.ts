import type { ResolvedTheme } from '../../theme/theme';

export const DIFF_THEME_NAMES: Readonly<Record<ResolvedTheme, 'pierre-light' | 'pierre-dark'>> = {
  light: 'pierre-light',
  dark: 'pierre-dark',
};

export function resolveDiffThemeName(theme: ResolvedTheme): 'pierre-light' | 'pierre-dark' {
  return DIFF_THEME_NAMES[theme];
}

export const DIFF_VIEW_UNSAFE_CSS = `
:host {
  --diffs-font-family: var(--font-mono);
  --diffs-header-font-family: var(--font-sans);
  --diffs-font-size: 12px;
  --diffs-line-height: 1.5;
  --diffs-bg: var(--baton-code-background);
  --diffs-fg: var(--baton-code-foreground);
  --diffs-addition-color-override: var(--baton-diff-addition);
  --diffs-deletion-color-override: var(--baton-diff-deletion);
  --diffs-modified-color-override: var(--baton-primary);
}

[data-diff-type="split"][data-overflow="wrap"] {
  --diffs-code-grid: var(--diffs-grid-number-column-width) minmax(0, 1fr);
}

[data-diffs-header] {
  position: sticky !important;
  top: 0;
  z-index: 4;
  background-color: var(--baton-code-background) !important;
  border-bottom: 1px solid var(--baton-border) !important;
  color: var(--baton-code-foreground) !important;
  align-items: center !important;
  font-family: var(--font-sans) !important;
  font-size: 12px !important;
  height: 32px !important;
  min-height: 32px !important;
  padding-block: 0 !important;
  padding-inline: 8px 12px !important;
}

[data-diffs-header]:hover {
  box-shadow: var(--baton-diff-header-hover-shadow);
}

:is([data-separator="line-info"], [data-separator="line-info-basic"]) {
  height: 24px !important;
  margin-block: 0 !important;
  --diffs-bg-separator: var(--baton-diff-separator-bg);
}

:is([data-separator="line-info"], [data-separator="line-info-basic"]) [data-separator-content] {
  color: var(--baton-diff-separator-fg) !important;
  font-family: var(--font-sans) !important;
  font-size: 11px !important;
}

:is([data-line], [data-line-annotation])[data-selected-line] {
  --diffs-line-bg: var(--baton-diff-selected-line-bg) !important;
}
`;
