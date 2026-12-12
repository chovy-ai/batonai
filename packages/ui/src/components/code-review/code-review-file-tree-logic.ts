import type { GitStatus, GitStatusEntry } from '@pierre/trees';
import type { ParsedCodeReviewFile } from './diff-patch';

export interface CodeReviewTreeEntry {
  readonly path: string;
  readonly status: GitStatus;
  readonly viewed: boolean;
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
): GitStatusEntry[] {
  return entries.map((entry) => ({
    path: entry.path,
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
