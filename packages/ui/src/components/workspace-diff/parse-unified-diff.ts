import { isTestChangedFile } from '../code-review/changed-file-kind';

export type DiffLineKind = 'context' | 'addition' | 'deletion';

export type DiffViewMode = 'unified' | 'split';

export interface DiffFileEntryView {
  readonly id: string;
  readonly path: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly movePath?: string;
  readonly diff?: string;
  readonly loading?: boolean;
  readonly error?: string;
  readonly truncated?: boolean;
}

export interface DiffFileCardLabels {
  readonly copyPath: string;
  readonly copiedPath: string;
  readonly openFile: string;
  readonly loadingDiff: string;
  readonly emptyDiff: string;
  readonly retry?: string;
  readonly partialDiffHint?: string;
}

export interface DiffSurfaceLabels extends DiffFileCardLabels {
  readonly toggleFileTree: string;
  readonly unifiedLabel: string;
  readonly splitLabel: string;
  readonly wordWrap: string;
  readonly collapseAll: string;
  readonly expandAll: string;
  readonly refresh: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly scopeLabel?: string;
  readonly filesHeader?: string;
  readonly hideWhitespace?: string;
  readonly showWhitespace?: string;
  readonly hideTests?: string;
  readonly showTests?: string;
  readonly hiddenTestsNotice?: string;
  readonly expandFolders?: string;
  readonly collapseFolders?: string;
}

export interface DiffSurfaceProps {
  readonly files: readonly DiffFileEntryView[];
  readonly loading?: boolean;
  readonly error?: string;
  readonly truncatedNotice?: string;
  readonly initialMode?: DiffViewMode;
  readonly initialTreeOpen?: boolean;
  readonly initialWordWrap?: boolean;
  readonly initialIgnoreWhitespace?: boolean;
  readonly initialHideTestFiles?: boolean;
  readonly initialFilesCollapsed?: boolean;
  readonly labels: DiffSurfaceLabels;
  readonly onRefresh?: () => void;
  readonly onRetry?: () => void;
  readonly onCopyPath?: (path: string) => void;
  readonly onOpenFile?: (path: string) => void;
}

export interface ParsedDiffLine {
  readonly kind: DiffLineKind;
  readonly oldLine?: number;
  readonly newLine?: number;
  readonly content: string;
}

export interface ParsedDiffHunk {
  readonly header: string;
  readonly lines: readonly ParsedDiffLine[];
}

export interface ParsedUnifiedDiff {
  readonly hunks: readonly ParsedDiffHunk[];
  readonly additions: number;
  readonly deletions: number;
}

export interface SplitDiffRow {
  readonly left?: ParsedDiffLine;
  readonly right?: ParsedDiffLine;
}

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

export function isDiffTestFile(path: string): boolean {
  return isTestChangedFile(path);
}

export function splitDiffPath(path: string): { readonly dir: string; readonly name: string } {
  const idx = path.lastIndexOf('/');
  if (idx < 0) {
    return { dir: '', name: path };
  }
  return { dir: path.slice(0, idx + 1), name: path.slice(idx + 1) };
}

export function resolveDiffKindBadge(kind: DiffFileEntryView['kind']): {
  readonly letter: 'A' | 'D' | 'M' | 'R';
  readonly textClass: string;
} {
  switch (kind) {
    case 'add':
      return { letter: 'A', textClass: 'text-diff-addition-foreground' };
    case 'delete':
      return { letter: 'D', textClass: 'text-diff-deletion-foreground' };
    case 'move':
      return { letter: 'R', textClass: 'text-diff-modified-icon' };
    default:
      return { letter: 'M', textClass: 'text-diff-modified-icon' };
  }
}

function isWhitespaceOnlyPair(del: ParsedDiffLine, add: ParsedDiffLine): boolean {
  return del.content.replace(/\s+/g, '') === add.content.replace(/\s+/g, '');
}

function collectRun(
  lines: readonly ParsedDiffLine[],
  start: number,
  kind: DiffLineKind,
): { readonly items: ParsedDiffLine[]; readonly nextIndex: number } {
  const items: ParsedDiffLine[] = [];
  let idx = start;
  while (idx < lines.length && lines[idx]?.kind === kind) {
    const item = lines[idx];
    if (item) {
      items.push(item);
    }
    idx += 1;
  }
  return { items, nextIndex: idx };
}

function appendPairedChanges(
  result: ParsedDiffLine[],
  dels: readonly ParsedDiffLine[],
  adds: readonly ParsedDiffLine[],
): void {
  const paired = Math.min(dels.length, adds.length);
  for (let k = 0; k < paired; k += 1) {
    const del = dels[k];
    const add = adds[k];
    if (del && add && isWhitespaceOnlyPair(del, add)) {
      result.push({
        kind: 'context',
        oldLine: del.oldLine,
        newLine: add.newLine,
        content: add.content,
      });
    } else {
      if (del) {
        result.push(del);
      }
      if (add) {
        result.push(add);
      }
    }
  }
  for (let k = paired; k < dels.length; k += 1) {
    const del = dels[k];
    if (del) {
      result.push(del);
    }
  }
  for (let k = paired; k < adds.length; k += 1) {
    const add = adds[k];
    if (add) {
      result.push(add);
    }
  }
}

function collapseWhitespaceOnlyChanges(lines: readonly ParsedDiffLine[]): ParsedDiffLine[] {
  const result: ParsedDiffLine[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line || line.kind === 'context') {
      if (line) {
        result.push(line);
      }
      i += 1;
      continue;
    }
    const delRun = collectRun(lines, i, 'deletion');
    const addRun = collectRun(lines, delRun.nextIndex, 'addition');
    i = addRun.nextIndex;
    appendPairedChanges(result, delRun.items, addRun.items);
  }
  return result;
}

export function parseUnifiedDiff(raw: string, ignoreWhitespace = false): ParsedUnifiedDiff {
  if (!raw.trim()) {
    return { hunks: [], additions: 0, deletions: 0 };
  }
  const rawLines = raw.replace(/\r\n/g, '\n').split('\n');
  const rawHunks: ParsedDiffHunk[] = [];
  let currentLines: ParsedDiffLine[] | null = null;
  let oldNum = 1;
  let newNum = 1;

  for (const line of rawLines) {
    const hunkMatch = HUNK_HEADER_RE.exec(line);
    if (hunkMatch) {
      oldNum = Number(hunkMatch[1]);
      newNum = Number(hunkMatch[2]);
      currentLines = [];
      rawHunks.push({ header: line, lines: currentLines });
      continue;
    }
    if (
      line.startsWith('diff --git ') ||
      line.startsWith('index ') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ') ||
      line.startsWith('\\ No newline')
    ) {
      continue;
    }
    if (!currentLines) {
      currentLines = [];
      rawHunks.push({ header: '@@ -1 +1 @@', lines: currentLines });
    }
    if (line.startsWith('+')) {
      currentLines.push({ kind: 'addition', newLine: newNum, content: line.slice(1) });
      newNum += 1;
    } else if (line.startsWith('-')) {
      currentLines.push({ kind: 'deletion', oldLine: oldNum, content: line.slice(1) });
      oldNum += 1;
    } else if (line.startsWith(' ') || line === '') {
      currentLines.push({
        kind: 'context',
        oldLine: oldNum,
        newLine: newNum,
        content: line.startsWith(' ') ? line.slice(1) : '',
      });
      oldNum += 1;
      newNum += 1;
    }
  }

  let additions = 0;
  let deletions = 0;
  const hunks: ParsedDiffHunk[] = rawHunks.map((hunk) => {
    const nextLines = ignoreWhitespace ? collapseWhitespaceOnlyChanges(hunk.lines) : hunk.lines;
    for (const item of nextLines) {
      if (item.kind === 'addition') {
        additions += 1;
      } else if (item.kind === 'deletion') {
        deletions += 1;
      }
    }
    return { header: hunk.header, lines: nextLines };
  });

  return { hunks, additions, deletions };
}

export function buildSplitDiffRows(lines: readonly ParsedDiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line) {
      break;
    }
    if (line.kind === 'context') {
      rows.push({ left: line, right: line });
      i += 1;
      continue;
    }
    const delRun: ParsedDiffLine[] = [];
    const addRun: ParsedDiffLine[] = [];
    while (i < lines.length && lines[i]?.kind === 'deletion') {
      const current = lines[i];
      if (current) {
        delRun.push(current);
      }
      i += 1;
    }
    while (i < lines.length && lines[i]?.kind === 'addition') {
      const current = lines[i];
      if (current) {
        addRun.push(current);
      }
      i += 1;
    }
    const maxLen = Math.max(delRun.length, addRun.length);
    for (let k = 0; k < maxLen; k += 1) {
      rows.push({ left: delRun[k], right: addRun[k] });
    }
  }
  return rows;
}
