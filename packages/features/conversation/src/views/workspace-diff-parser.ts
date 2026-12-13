export interface DiffLine {
  readonly kind: 'context' | 'addition' | 'deletion';
  readonly oldLine?: number;
  readonly newLine?: number;
  readonly content: string;
}

export interface DiffHunk {
  readonly header: string;
  readonly lines: readonly DiffLine[];
}

export interface ParsedDiff {
  readonly hunks: readonly DiffHunk[];
  readonly additions: number;
  readonly deletions: number;
}

export interface SplitRow {
  readonly left?: DiffLine;
  readonly right?: DiffLine;
}

const HUNK_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

export function splitSessionDiffPath(path: string): {
  readonly dir: string;
  readonly name: string;
} {
  const idx = path.lastIndexOf('/');
  if (idx < 0) {
    return { dir: '', name: path };
  }
  return { dir: path.slice(0, idx + 1), name: path.slice(idx + 1) };
}

export function resolveSessionDiffKind(kind: 'add' | 'delete' | 'update' | 'move'): {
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

export function parseSessionUnifiedDiff(raw: string): ParsedDiff {
  if (!raw.trim()) {
    return { hunks: [], additions: 0, deletions: 0 };
  }
  const hunks: DiffHunk[] = [];
  let lines: DiffLine[] | null = null;
  let oldNum = 1;
  let newNum = 1;
  let additions = 0;
  let deletions = 0;

  for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
    const match = HUNK_RE.exec(line);
    if (match) {
      oldNum = Number(match[1]);
      newNum = Number(match[2]);
      lines = [];
      hunks.push({ header: line, lines });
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
    if (!lines) {
      lines = [];
      hunks.push({ header: '@@ -1 +1 @@', lines });
    }
    if (line.startsWith('+')) {
      lines.push({ kind: 'addition', newLine: newNum, content: line.slice(1) });
      newNum += 1;
      additions += 1;
    } else if (line.startsWith('-')) {
      lines.push({ kind: 'deletion', oldLine: oldNum, content: line.slice(1) });
      oldNum += 1;
      deletions += 1;
    } else if (line.startsWith(' ') || line === '') {
      lines.push({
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

export function buildSessionSplitRows(lines: readonly DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const current = lines[i];
    if (!current) {
      break;
    }
    if (current.kind === 'context') {
      rows.push({ left: current, right: current });
      i += 1;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i]?.kind === 'deletion') {
      const item = lines[i];
      if (item) {
        dels.push(item);
      }
      i += 1;
    }
    while (i < lines.length && lines[i]?.kind === 'addition') {
      const item = lines[i];
      if (item) {
        adds.push(item);
      }
      i += 1;
    }
    const count = Math.max(dels.length, adds.length);
    for (let k = 0; k < count; k += 1) {
      rows.push({ left: dels[k], right: adds[k] });
    }
  }
  return rows;
}
