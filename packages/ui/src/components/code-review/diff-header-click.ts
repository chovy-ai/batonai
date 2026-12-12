export function getDiffHeaderFileKey(header: HTMLElement): string | null {
  const root = header.getRootNode();
  // Pierre renders the prefix through a slot; its React controls live on the shadow host.
  return root instanceof ShadowRoot
    ? (root.host.querySelector('[data-diff-file-key]')?.getAttribute('data-diff-file-key') ?? null)
    : (header.querySelector('[data-diff-file-key]')?.getAttribute('data-diff-file-key') ?? null);
}

export function getDiffHeaderToggleFileKey(event: MouseEvent): string | null {
  const path = event.composedPath?.() ?? [];
  for (const node of path) {
    if (!(node instanceof HTMLElement)) {
      continue;
    }
    if (node instanceof HTMLButtonElement || node instanceof HTMLAnchorElement) {
      return null;
    }
    if (node.hasAttribute('data-viewed-toggle')) {
      return null;
    }
    if (node.hasAttribute('data-diffs-header')) {
      return getDiffHeaderFileKey(node);
    }
  }
  return null;
}
