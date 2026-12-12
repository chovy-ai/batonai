import type { FileTree as FileTreeModel } from '@pierre/trees';
import {
  arePathListsEqual,
  buildDiffFileTreeUpdates,
  compareDiffFileTreeEntries,
  type PresentedDiffFileTree,
} from './code-review-file-tree-logic';

export function createTreeOrdering() {
  let currentPositions: ReadonlyMap<string, number> = new Map();
  return {
    sort: compareDiffFileTreeEntries(() => currentPositions),
    update(nextPositions: ReadonlyMap<string, number>) {
      currentPositions = nextPositions;
    },
  };
}

const collapsedDirectoriesByExpansionKey = new Map<string, readonly string[]>();

export function rememberCollapsedTreeDirectories(
  model: FileTreeModel,
  expansionKey: string | undefined,
  applied: { readonly key: string; readonly paths: ReadonlySet<string> } | null,
): void {
  if (expansionKey === undefined || applied?.key !== expansionKey) {
    return;
  }
  const collapsed = new Set(collapsedDirectoriesByExpansionKey.get(expansionKey));
  for (const path of applied.paths) {
    const directory = model.getItem(path);
    if (directory === null || !('isExpanded' in directory)) {
      continue;
    }
    if (directory.isExpanded()) {
      collapsed.delete(path);
    } else {
      collapsed.add(path);
    }
  }
  collapsedDirectoriesByExpansionKey.set(expansionKey, [...collapsed]);
}

export interface SyncTreePathsOptions {
  readonly model: FileTreeModel;
  readonly presented: PresentedDiffFileTree;
  readonly directoryPaths: readonly string[];
  readonly expansionKey: string | undefined;
  readonly mounted: PresentedDiffFileTree | null;
  readonly applied: { readonly key: string; readonly paths: ReadonlySet<string> } | null;
  readonly setSyncingSelection: (syncing: boolean) => void;
}

function resetTreePreservingState(
  model: FileTreeModel,
  mounted: PresentedDiffFileTree,
  presented: PresentedDiffFileTree,
  directoryPaths: readonly string[],
  setSyncingSelection: (syncing: boolean) => void,
): void {
  const modelPaths = presented.paths;
  const focusedPath = model.getFocusedPath();
  const nextFocusedPath =
    focusedPath === null ? null : presented.modelPath(mounted.selectionPath(focusedPath));
  const selectedPaths = model
    .getSelectedPaths()
    .map((path) => presented.modelPath(mounted.selectionPath(path)))
    .filter((path) => path.endsWith('/') || modelPaths.includes(path));
  const collapsedDirectories = directoryPaths.filter((path) => {
    const directory = model.getItem(path);
    return directory !== null && 'isExpanded' in directory && !directory.isExpanded();
  });

  setSyncingSelection(true);
  model.resetPaths(modelPaths);
  for (const path of model.getSelectedPaths()) {
    model.getItem(path)?.deselect();
  }
  for (const path of selectedPaths) {
    model.getItem(path)?.select();
  }
  queueMicrotask(() => setSyncingSelection(false));

  for (const path of collapsedDirectories) {
    const directory = model.getItem(path);
    if (directory !== null && 'collapse' in directory) {
      directory.collapse();
    }
  }
  if (
    nextFocusedPath !== null &&
    (modelPaths.includes(nextFocusedPath) || directoryPaths.includes(nextFocusedPath))
  ) {
    model.focusPath(nextFocusedPath);
  }
}

function applySavedExpansion(
  model: FileTreeModel,
  directoryPaths: readonly string[],
  expansionKey: string,
  applied: { readonly key: string; readonly paths: ReadonlySet<string> } | null,
): { readonly key: string; readonly paths: ReadonlySet<string> } {
  const shown = applied?.key === expansionKey ? applied.paths : new Set<string>();
  const collapsed = collapsedDirectoriesByExpansionKey.get(expansionKey) ?? [];
  for (const path of directoryPaths) {
    if (shown.has(path)) {
      continue;
    }
    const directory = model.getItem(path);
    if (directory === null || !('expand' in directory)) {
      continue;
    }
    if (collapsed.includes(path)) {
      directory.collapse();
    } else {
      directory.expand();
    }
  }
  return { key: expansionKey, paths: new Set(directoryPaths) };
}

export function syncTreePaths({
  model,
  presented,
  directoryPaths,
  expansionKey,
  mounted,
  applied,
  setSyncingSelection,
}: SyncTreePathsOptions): {
  readonly nextMounted: PresentedDiffFileTree;
  readonly nextApplied: { readonly key: string; readonly paths: ReadonlySet<string> } | null;
  readonly changed: boolean;
} {
  const modelPaths = presented.paths;
  if (mounted !== null && arePathListsEqual(mounted.paths, modelPaths)) {
    return { nextMounted: mounted, nextApplied: applied, changed: false };
  }
  if (mounted === null) {
    model.resetPaths(modelPaths);
  } else if (mounted.paths.every((path, index) => modelPaths[index] === path)) {
    const updates = buildDiffFileTreeUpdates(mounted.paths, modelPaths);
    if (updates.length > 0) {
      model.batch(updates);
    }
  } else {
    resetTreePreservingState(model, mounted, presented, directoryPaths, setSyncingSelection);
  }

  const nextApplied =
    expansionKey === undefined
      ? applied
      : applySavedExpansion(model, directoryPaths, expansionKey, applied);
  return { nextMounted: presented, nextApplied, changed: true };
}

export function selectTreeModelPath(
  model: FileTreeModel,
  modelPath: string,
  setSyncingSelection: (syncing: boolean) => void,
): void {
  const item = model.getItem(modelPath);
  if (!item || item.isDirectory()) {
    return;
  }
  setSyncingSelection(true);
  for (const current of model.getSelectedPaths()) {
    if (current !== modelPath) {
      model.getItem(current)?.deselect();
    }
  }
  let ancestor = '';
  for (const segment of modelPath.split('/').slice(0, -1)) {
    ancestor += `${segment}/`;
    const directory = model.getItem(ancestor);
    if (directory !== null && 'expand' in directory) {
      directory.expand();
    }
  }
  item.select();
  model.scrollToPath(modelPath, { offset: 'nearest' });
  queueMicrotask(() => setSyncingSelection(false));
}

export function findRepeatedSelectedTreePath(
  model: FileTreeModel,
  modelPaths: readonly string[],
  event: {
    readonly defaultPrevented: boolean;
    readonly button: number;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly shiftKey: boolean;
    readonly altKey: boolean;
    readonly nativeEvent: { composedPath(): EventTarget[] };
  },
): string | undefined {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return undefined;
  }
  const selected = model.getSelectedPaths();
  const path = selected.length === 1 ? selected[0] : undefined;
  if (!path || !modelPaths.includes(path)) {
    return undefined;
  }
  const clickedSelectedRow = event.nativeEvent
    .composedPath()
    .some((node) => node instanceof HTMLElement && node.getAttribute('data-item-path') === path);
  return clickedSelectedRow ? path : undefined;
}
