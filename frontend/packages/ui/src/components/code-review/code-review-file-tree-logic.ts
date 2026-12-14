import type {
  FileTreeBatchOperation,
  FileTreeIconConfig,
  FileTreeSortComparator,
  GitStatus,
  GitStatusEntry,
} from '@pierre/trees';
import type { ReactNode } from 'react';
import {
  basenameOfPath,
  CODE_REVIEW_PIERRE_ICONS,
  resolveCodeReviewIconForFile,
} from './code-review-tree-icons';
import type { ParsedCodeReviewFile } from './diff-patch';

export interface CodeReviewTreeEntry {
  readonly path: string;
  readonly status: GitStatus;
  readonly viewed: boolean;
}

export interface CodeReviewFileTreeProps {
  readonly entries: readonly CodeReviewTreeEntry[];
  readonly selectedPath?: string;
  readonly expansionKey?: string;
  readonly headingLabel: string;
  readonly ariaLabel: string;
  readonly expandAllLabel: string;
  readonly collapseAllLabel: string;
  readonly viewedSummary?: string;
  readonly headerAccessory?: ReactNode;
  readonly footer?: ReactNode;
  readonly onSelectFile: (path: string) => void;
  readonly className?: string;
}

export function mapFileStatusToGitStatus(status: string): GitStatus {
  const normalized = status.toLowerCase();
  if (normalized === 'added' || normalized === 'new') {
    return 'added';
  }
  if (normalized === 'removed' || normalized === 'deleted') {
    return 'deleted';
  }
  if (normalized === 'renamed' || normalized === 'rename-pure' || normalized === 'rename-changed') {
    return 'renamed';
  }
  return 'modified';
}

export function buildCodeReviewTreeEntries(
  files: readonly ParsedCodeReviewFile[],
  viewedPaths: ReadonlySet<string>,
): CodeReviewTreeEntry[] {
  return files.map((file) => ({
    path: file.path,
    status: mapFileStatusToGitStatus(file.status),
    viewed: viewedPaths.has(file.path),
  }));
}

export function buildCodeReviewGitStatus(
  entries: readonly CodeReviewTreeEntry[],
  mapPath?: (path: string) => string,
): GitStatusEntry[] {
  return entries.map((entry) => ({
    path: mapPath ? mapPath(entry.path) : entry.path,
    status: entry.viewed ? 'ignored' : entry.status,
  }));
}

export function collectTreeDirectoryPaths(paths: readonly string[]): string[] {
  const directories = new Set<string>();
  for (const path of paths) {
    const segments = path.split('/');
    let current = '';
    for (const segment of segments.slice(0, -1)) {
      current += `${segment}/`;
      directories.add(current);
    }
  }
  return [...directories];
}

export interface PresentedDiffFileTree {
  readonly paths: readonly string[];
  readonly selectionPath: (modelPath: string) => string;
  readonly modelPath: (path: string) => string;
  readonly icons: typeof CODE_REVIEW_PIERRE_ICONS | FileTreeIconConfig;
}

/**
 * Pierre cannot store a file and a directory at the same path. Give only those
 * colliding files an invisible `\u200b` suffix, keeping real paths at the boundary.
 */
export function diffFileTreeModel(paths: readonly string[]): PresentedDiffFileTree {
  const directories = new Set(collectTreeDirectoryPaths(paths));
  const occupiedNames = new Set(paths.flatMap((path) => path.toLowerCase().split('/')));
  const selectionByModelPath = new Map<string, string>();
  const modelBySelectionPath = new Map<string, string>();
  const byFileName: Record<string, string | { readonly name: string; readonly token?: string }> = {
    ...CODE_REVIEW_PIERRE_ICONS.byFileName,
  };
  const modelPaths = paths.map((path) => {
    if (!directories.has(`${path}/`)) {
      return path;
    }
    let modelPath = path;
    do {
      modelPath += '\u200b';
    } while (occupiedNames.has(basenameOfPath(modelPath).toLowerCase()));
    occupiedNames.add(basenameOfPath(modelPath).toLowerCase());
    selectionByModelPath.set(modelPath, path);
    modelBySelectionPath.set(path, modelPath);
    const icon = resolveCodeReviewIconForFile(path);
    if (icon !== null) {
      byFileName[basenameOfPath(modelPath)] = icon;
    }
    return modelPath;
  });
  return {
    paths: modelBySelectionPath.size === 0 ? paths : modelPaths,
    selectionPath: (modelPath: string) => selectionByModelPath.get(modelPath) ?? modelPath,
    modelPath: (path: string) => modelBySelectionPath.get(path) ?? path,
    icons:
      modelBySelectionPath.size === 0
        ? CODE_REVIEW_PIERRE_ICONS
        : ({ ...CODE_REVIEW_PIERRE_ICONS, byFileName } as FileTreeIconConfig),
  };
}

export function compareDiffFileTreeEntries(
  getPositions: () => ReadonlyMap<string, number>,
): FileTreeSortComparator {
  return (left, right) => {
    const positions = getPositions();
    return (
      (positions.get(left.path) ?? Number.MAX_SAFE_INTEGER) -
        (positions.get(right.path) ?? Number.MAX_SAFE_INTEGER) ||
      left.depth - right.depth ||
      left.path.localeCompare(right.path)
    );
  };
}

function pathDepth(path: string): number {
  return path.split('/').filter(Boolean).length;
}

export function buildDiffFileTreeUpdates(
  previousPaths: readonly string[],
  nextPaths: readonly string[],
): FileTreeBatchOperation[] {
  const previousDirectories = new Set(collectTreeDirectoryPaths(previousPaths));
  const nextDirectories = new Set(collectTreeDirectoryPaths(nextPaths));
  const previous = new Set(previousPaths);
  const next = new Set(nextPaths);
  const updates: FileTreeBatchOperation[] = [];

  for (const path of previousPaths) {
    if (!next.has(path)) {
      updates.push({ type: 'remove', path });
    }
  }
  const removedDirectories = [...previousDirectories]
    .filter((directory) => !nextDirectories.has(directory))
    .sort((left, right) => pathDepth(right) - pathDepth(left));
  for (const directory of removedDirectories) {
    updates.push({ type: 'remove', path: directory, recursive: true });
  }

  const addedDirectories = [...nextDirectories]
    .filter((directory) => !previousDirectories.has(directory))
    .sort((left, right) => pathDepth(left) - pathDepth(right));
  for (const directory of addedDirectories) {
    updates.push({ type: 'add', path: directory });
  }
  for (const path of nextPaths) {
    if (!previous.has(path)) {
      updates.push({ type: 'add', path });
    }
  }
  return updates;
}

export interface FileTreeExpansionModel {
  getItem(path: string): unknown;
}

interface DirectoryHandle {
  isDirectory(): boolean;
  isExpanded(): boolean;
  expand(): void;
  collapse(): void;
}

function asDirectoryHandle(item: unknown): DirectoryHandle | null {
  if (
    typeof item !== 'object' ||
    item === null ||
    !('isDirectory' in item) ||
    typeof item.isDirectory !== 'function' ||
    !item.isDirectory() ||
    !('isExpanded' in item) ||
    typeof item.isExpanded !== 'function' ||
    !('expand' in item) ||
    typeof item.expand !== 'function' ||
    !('collapse' in item) ||
    typeof item.collapse !== 'function'
  ) {
    return null;
  }
  return item as DirectoryHandle;
}

export function subscribeOncePerTask(
  model: { subscribe(listener: () => void): () => void },
  listener: () => void,
): () => void {
  let queued = false;
  let subscribed = true;
  const unsubscribe = model.subscribe(() => {
    if (queued) {
      return;
    }
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (subscribed) {
        listener();
      }
    });
  });
  return () => {
    subscribed = false;
    unsubscribe();
  };
}

export function areAllDirectoriesExpanded(
  model: FileTreeExpansionModel,
  directoryPaths: readonly string[],
): boolean {
  return (
    directoryPaths.length > 0 &&
    directoryPaths.every((path) => asDirectoryHandle(model.getItem(path))?.isExpanded() ?? false)
  );
}

export function setAllDirectoriesExpanded(
  model: FileTreeExpansionModel,
  directoryPaths: readonly string[],
  expanded: boolean,
): void {
  for (const path of directoryPaths) {
    const item = asDirectoryHandle(model.getItem(path));
    if (item === null || item.isExpanded() === expanded) {
      continue;
    }
    if (expanded) {
      item.expand();
    } else {
      item.collapse();
    }
  }
}

export function arePathListsEqual(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((path, index) => right[index] === path);
}
