import type { CSSProperties } from 'react';

export const CODE_REVIEW_TREE_UNSAFE_CSS = `
  :host {
    --trees-bg-override: transparent;
    --trees-selected-bg-override: var(--baton-tree-selected-bg);
    --trees-hover-bg-override: var(--baton-tree-hover-bg);
    --trees-border-color-override: var(--baton-tree-border);
    --trees-font-family-override: var(--font-sans);
    --trees-font-size-override: 0.75rem;
  }
  [data-truncate-content='visible'] { overflow: hidden; text-overflow: ellipsis; }
  [data-truncate-marker] { display: none; }
  button[data-type='item'], button[data-type='item']::before { border-radius: var(--baton-radius-md); }
`;

export function createCodeReviewTreeStyle(colorScheme: 'light' | 'dark'): CSSProperties {
  return {
    colorScheme,
    ['--trees-fg-override' as string]: 'var(--baton-foreground)',
    ['--trees-fg-muted-override' as string]: 'var(--baton-muted-foreground)',
    ['--trees-status-ignored-override' as string]: 'var(--baton-muted-foreground)',
  };
}
