import type { DiffLine } from './parse-diff';

const lineColor = {
  added: 'bg-diff-add text-diff-add-foreground',
  removed: 'bg-diff-del text-diff-del-foreground',
  context: '',
  header: 'text-muted-foreground',
};

const compactLineColor = {
  added: 'bg-diff-add text-diff-add-foreground',
  removed: 'bg-diff-del text-diff-del-foreground',
  context: 'text-muted-foreground',
  header: 'text-muted-foreground',
};

export function renderDiffRow(
  left: DiffLine | undefined,
  right: DiffLine | undefined,
  split: boolean,
  compact: boolean,
) {
  if (!split) {
    return lineContent(left, 'both', compact);
  }
  if (left?.kind === 'header') {
    return lineContent(left, 'before', compact);
  }
  return (
    <div className="grid grid-cols-2 divide-x divide-border">
      {lineContent(left, 'before', compact)}
      {lineContent(right, 'after', compact)}
    </div>
  );
}

function lineContent(
  line: DiffLine | undefined,
  side: 'before' | 'after' | 'both',
  compact: boolean,
) {
  const palette = compact ? compactLineColor : lineColor;
  if (compact) {
    return (
      <div
        className={`flex min-h-5 items-center ${line?.kind === 'header' ? '-translate-y-0.5 px-2.5 text-[10px]' : 'px-2'} ${palette[line?.kind ?? 'header']}`}
      >
        <code className={`whitespace-pre ${line?.kind === 'context' ? 'translate-y-0.5' : ''}`}>
          {line?.kind === 'context' ? line.text.slice(1) || ' ' : line?.text || ' '}
        </code>
      </div>
    );
  }
  return (
    <div className={`flex min-h-5 items-start gap-1 ${palette[line?.kind ?? 'header']}`}>
      {side !== 'after' && (
        <span aria-hidden="true" className="w-10 shrink-0 pr-1 text-right text-muted-foreground">
          {line?.before}
        </span>
      )}
      {side !== 'before' && (
        <span aria-hidden="true" className="w-10 shrink-0 pr-1 text-right text-muted-foreground">
          {line?.after}
        </span>
      )}
      <code className="whitespace-pre px-1">{line?.text || ' '}</code>
    </div>
  );
}
