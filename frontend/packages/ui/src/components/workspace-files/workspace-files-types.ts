export interface WorkspaceFileEntry {
  readonly name: string;
  readonly path: string;
  readonly kind: 'file' | 'directory';
}

export type WorkspaceFilePreviewContent =
  | {
      readonly kind: 'text';
      readonly path: string;
      readonly text: string;
      readonly truncated?: boolean;
    }
  | { readonly kind: 'html'; readonly path: string; readonly text: string }
  | { readonly kind: 'image'; readonly path: string; readonly url: string }
  | { readonly kind: 'pdf'; readonly path: string; readonly name: string }
  | {
      readonly kind: 'binary';
      readonly path: string;
      readonly name?: string;
      readonly sizeLabel?: string;
    };

export interface WorkspaceFileTreeLabels {
  readonly rootLabel: string;
  readonly filterPlaceholder: string;
  readonly openInEditor: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly truncatedNotice: string;
  readonly loading: string;
  readonly refresh?: string;
  readonly expandAll?: string;
  readonly collapseAll?: string;
  readonly noMatches?: string;
  readonly retry?: string;
  readonly clearFilter?: string;
}

export interface FilePreviewSurfaceLabels {
  readonly toggleTree: string;
  readonly wordWrap: string;
  readonly copyPath: string;
  readonly copiedPath: string;
  readonly previewMode: string;
  readonly sourceMode: string;
  readonly truncatedBanner: string;
  readonly loading: string;
  readonly openLightbox: string;
  readonly retry?: string;
  readonly zoomIn?: string;
  readonly zoomOut?: string;
  readonly fitImage?: string;
  readonly actualSize?: string;
  readonly imageLoading?: string;
  readonly imageError?: string;
  readonly binaryTitle?: string;
  readonly binaryDescription?: string;
}

export interface FlatFileTreeRow {
  readonly entry: WorkspaceFileEntry;
  readonly depth: number;
  readonly expanded: boolean;
}

export type WorkspaceFileIconKind = 'code' | 'image' | 'spreadsheet' | 'text' | 'file';

export function classifyWorkspaceFileIcon(name: string): WorkspaceFileIconKind {
  if (
    /\.(?:tsx?|jsx?|mjs|cjs|py|go|rs|json|jsonc|css|scss|html|htm|sh|bash|zsh|yml|yaml|toml|sql|proto|xml|c|cpp|h|java|kt|swift|rb|php)$/i.test(
      name,
    )
  ) {
    return 'code';
  }
  if (/\.(?:png|jpe?g|gif|webp|svg|ico|bmp|avif)$/i.test(name)) {
    return 'image';
  }
  if (/\.(?:csv|tsv|xlsx?|ods)$/i.test(name)) {
    return 'spreadsheet';
  }
  if (/\.(?:md|mdx|markdown|txt|log|rst|env|gitignore|lock)$/i.test(name)) {
    return 'text';
  }
  return 'file';
}

export function sortWorkspaceEntries(entries: readonly WorkspaceFileEntry[]): WorkspaceFileEntry[] {
  return [...entries].sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'directory' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export function flattenWorkspaceTree(
  entries: readonly WorkspaceFileEntry[],
  childrenByPath: Readonly<Record<string, readonly WorkspaceFileEntry[]>>,
  expandedSet: ReadonlySet<string>,
  query: string,
  depth = 0,
): FlatFileTreeRow[] {
  const sorted = sortWorkspaceEntries(entries);
  const rows: FlatFileTreeRow[] = [];
  for (const entry of sorted) {
    const expanded = entry.kind === 'directory' && expandedSet.has(entry.path);
    const childRows = expanded
      ? flattenWorkspaceTree(
          childrenByPath[entry.path] ?? [],
          childrenByPath,
          expandedSet,
          query,
          depth + 1,
        )
      : [];
    const matches = !query || entry.name.toLowerCase().includes(query);
    if (matches || childRows.length > 0) {
      rows.push({ entry, depth, expanded });
      rows.push(...childRows);
    }
  }
  return rows;
}

export function isMarkdownFilePath(path: string): boolean {
  return /\.(?:md|mdx|markdown)$/i.test(path);
}
