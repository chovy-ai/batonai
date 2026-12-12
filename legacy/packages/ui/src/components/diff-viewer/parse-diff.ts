export interface DiffLine {
  readonly id: number;
  readonly kind: 'added' | 'removed' | 'context' | 'header';
  readonly text: string;
  readonly before?: number;
  readonly after?: number;
}

const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

export function parseDiff(patch: string): readonly DiffLine[] {
  const lines = patch.split('\n');
  if (lines.at(-1) === '') {
    lines.pop();
  }
  let before: number | undefined;
  let after: number | undefined;
  return lines.map((text, id) => {
    const numbers = hunk.exec(text);
    if (numbers) {
      before = Number(numbers[1]);
      after = Number(numbers[2]);
      return { id, kind: 'header', text };
    }
    if (text.startsWith('diff --git ')) {
      before = after = undefined;
    }
    if (before !== undefined && after !== undefined) {
      if (text.startsWith('+')) {
        return { id, kind: 'added', text, after: after++ };
      }
      if (text.startsWith('-')) {
        return { id, kind: 'removed', text, before: before++ };
      }
      if (text.startsWith(' ')) {
        return { id, kind: 'context', text, before: before++, after: after++ };
      }
    }
    return { id, kind: 'header', text };
  });
}

export function pairChanges(lines: readonly DiffLine[]) {
  const rows: { id: number; left?: DiffLine; right?: DiffLine }[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) {
      const left = removed[i];
      const right = added[i];
      const id = (left ?? right)?.id;
      if (id !== undefined) {
        rows.push({ id, left, right });
      }
    }
    removed = [];
    added = [];
  };
  for (const line of lines) {
    if (line.kind === 'removed') {
      removed.push(line);
    } else if (line.kind === 'added') {
      added.push(line);
    } else {
      flush();
      rows.push({ id: line.id, left: line, right: line.kind === 'header' ? undefined : line });
    }
  }
  flush();
  return rows;
}
