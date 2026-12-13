import type { CSSProperties, PointerEvent } from 'react';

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
  @media (forced-colors: active) {
    :host {
      --trees-selected-bg-override: Highlight;
      --trees-selected-fg-override: HighlightText;
      --trees-selected-focused-border-color-override: HighlightText;
    }
    button[data-item-selected='true'] { forced-color-adjust: none; }
    button[data-item-selected='true'] * { color: HighlightText; }
  }
`;

export function createCodeReviewTreeStyle(colorScheme: 'light' | 'dark'): CSSProperties {
  const lightStatusOverrides =
    colorScheme === 'light'
      ? {
          ['--trees-status-added-override' as string]: 'var(--baton-diff-addition-foreground)',
          ['--trees-status-deleted-override' as string]: 'var(--baton-diff-deletion-foreground)',
          ['--trees-status-modified-override' as string]: 'var(--baton-info-foreground)',
          ['--trees-status-renamed-override' as string]: 'var(--baton-info-foreground)',
          ['--trees-git-added-color-override' as string]: 'var(--baton-diff-addition-foreground)',
          ['--trees-git-deleted-color-override' as string]: 'var(--baton-diff-deletion-foreground)',
          ['--trees-git-modified-color-override' as string]: 'var(--baton-info-foreground)',
          ['--trees-git-renamed-color-override' as string]: 'var(--baton-info-foreground)',
        }
      : {};
  return {
    colorScheme,
    ['--trees-fg-override' as string]: 'var(--baton-foreground)',
    ['--trees-fg-muted-override' as string]: 'var(--baton-muted-foreground)',
    ['--trees-status-ignored-override' as string]: 'var(--baton-muted-foreground)',
    ...lightStatusOverrides,
  };
}

/** Clipped labels cannot scroll sideways, so a clipped row gets its full name as a native tooltip. */
export function titleClippedPierreTreeRow(event: PointerEvent<HTMLElement>): void {
  const row = event.nativeEvent
    .composedPath()
    .find(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.matches("button[data-type='item']"),
    );
  if (!row) {
    return;
  }
  const label = row.getAttribute('aria-label');
  const clipped = Array.from(
    row.querySelectorAll<HTMLElement>("[data-truncate-content='visible']"),
  ).some((element) => element.scrollWidth > element.clientWidth);
  if (label && clipped) {
    row.title = label;
  } else {
    row.removeAttribute('title');
  }
}
