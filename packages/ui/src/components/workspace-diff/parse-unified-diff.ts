export type DiffLineKind = 'context' | 'addition' | 'deletion';

export type DiffViewMode = 'unified' | 'split';

export interface DiffFileEntryView {
  readonly id: string;
  readonly path: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly movePath?: string;
  readonly diff?: string;
  readonly loading?: boolean;
}

export interface DiffFileCardLabels {
  readonly copyPath: string;
  readonly copiedPath: string;
  readonly openFile: string;
  readonly loadingDiff: string;
  readonly emptyDiff: string;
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
}

export interface DiffSurfaceProps {
  readonly files: readonly DiffFileEntryView[];
  readonly loading?: boolean;
  readonly initialMode?: DiffViewMode;
  readonly initialTreeOpen?: boolean;
  readonly labels: DiffSurfaceLabels;
  readonly onRefresh?: () => void;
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

export function parseUnifiedDiff(raw: string): ParsedUnifiedDiff {
  if (!raw.trim()) {
    return { hunks: [], additions: 0, deletions: 0 };
  }
  const rawLines = raw.replace(/\r\n/g, '\n').split('\n');
  const hunks: ParsedDiffHunk[] = [];
  let currentLines: ParsedDiffLine[] | null = null;
  let oldNum = 1;
  let newNum = 1;
  let additions = 0;
  let deletions = 0;

  for (const line of rawLines) {
    const hunkMatch = HUNK_HEADER_RE.exec(line);
    if (hunkMatch) {
      oldNum = Number(hunkMatch[1]);
      newNum = Number(hunkMatch[2]);
      currentLines = [];
      hunks.push({ header: line, lines: currentLines });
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
      hunks.push({ header: '@@ -1 +1 @@', lines: currentLines });
    }
    if (line.startsWith('+')) {
      currentLines.push({ kind: 'addition', newLine: newNum, content: line.slice(1) });
      newNum += 1;
      additions += 1;
    } else if (line.startsWith('-')) {
      currentLines.push({ kind: 'deletion', oldLine: oldNum, content: line.slice(1) });
      oldNum += 1;
      deletions += 1;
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
