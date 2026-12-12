import { type FileDiffMetadata, parsePatchFiles } from '@pierre/diffs';

export type CodeReviewLineSide = 'LEFT' | 'RIGHT';

export interface CodeReviewLineClickEvent {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
}

export interface CodeReviewAnnotation<TData = unknown> {
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
  readonly metadata: TData;
}

export interface CodeReviewViewHandle {
  scrollToFile(path: string): void;
  scrollToLine(path: string, lineNumber: number, side?: CodeReviewLineSide): void;
}

export interface CodeReviewFileInput {
  readonly path: string;
  readonly previousPath?: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly patch?: string;
}

export interface ParsedCodeReviewFile {
  readonly path: string;
  readonly previousPath?: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly fileDiff?: FileDiffMetadata;
  readonly hasPatch: boolean;
}

function buildUnifiedHeader(file: CodeReviewFileInput): string {
  const oldPath = file.previousPath || file.path;
  const newPath = file.path;
  if (file.status === 'added') {
    return `diff --git a/${newPath} b/${newPath}\nnew file mode 100644\n--- /dev/null\n+++ b/${newPath}\n`;
  }
  if (file.status === 'removed' || file.status === 'deleted') {
    return `diff --git a/${oldPath} b/${oldPath}\ndeleted file mode 100644\n--- a/${oldPath}\n+++ /dev/null\n`;
  }
  if (file.previousPath && file.previousPath !== file.path) {
    return `diff --git a/${oldPath} b/${newPath}\nrename from ${oldPath}\nrename to ${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
  }
  return `diff --git a/${oldPath} b/${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
}

export function parseSingleFilePatch(file: CodeReviewFileInput): FileDiffMetadata | undefined {
  const patch = file.patch?.trim();
  if (!patch) {
    return undefined;
  }
  const fullPatch = patch.startsWith('diff --git ')
    ? patch
    : `${buildUnifiedHeader(file)}${patch}\n`;
  try {
    const parsed = parsePatchFiles(fullPatch);
    return parsed[0]?.files[0];
  } catch {
    return undefined;
  }
}

export function parseCodeReviewFiles(
  files: readonly CodeReviewFileInput[],
  fallbackUnifiedDiff?: string,
): ParsedCodeReviewFile[] {
  const fallbackByPath = new Map<string, FileDiffMetadata>();
  if (fallbackUnifiedDiff?.trim()) {
    try {
      for (const patch of parsePatchFiles(fallbackUnifiedDiff)) {
        for (const diff of patch.files) {
          fallbackByPath.set(diff.name, diff);
        }
      }
    } catch {
      // Fall back gracefully when unified diff cannot be parsed.
    }
  }
  return files.map((file) => {
    const fileDiff = parseSingleFilePatch(file) ?? fallbackByPath.get(file.path);
    return {
      path: file.path,
      previousPath: file.previousPath,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      fileDiff,
      hasPatch: Boolean(fileDiff),
    };
  });
}

export function isLineInFileDiff(
  fileDiff: FileDiffMetadata | undefined,
  line: number,
  side: 'LEFT' | 'RIGHT',
): boolean {
  if (!fileDiff || line <= 0) {
    return false;
  }
  for (const hunk of fileDiff.hunks) {
    if (side === 'LEFT') {
      const start = hunk.deletionStart;
      const end = start + Math.max(0, hunk.deletionCount - 1);
      if (hunk.deletionCount > 0 && line >= start && line <= end) {
        return true;
      }
    } else {
      const start = hunk.additionStart;
      const end = start + Math.max(0, hunk.additionCount - 1);
      if (hunk.additionCount > 0 && line >= start && line <= end) {
        return true;
      }
    }
  }
  return false;
}
