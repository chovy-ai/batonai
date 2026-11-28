import type { ReactNode } from 'react';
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
  inline = false,
  headerMeta?: ReactNode,
) {
  if (inline) {
    if (left?.kind === 'header') {
      return (
        <div className="flex min-h-6 items-center justify-between gap-2 bg-code-header px-2.5 text-[10.5px] text-muted-foreground">
          <code className="whitespace-pre">{left.text}</code>
          {headerMeta && <span className="shrink-0">{headerMeta}</span>}
        </div>
      );
    }
    return (
      <div
        className={`flex ${left?.kind === 'context' ? 'min-h-5.75' : 'min-h-4.75'} items-center ${compactLineColor[left?.kind ?? 'context']}`}
      >
        <span aria-hidden="true" className="w-7 shrink-0 text-right text-[10.5px] opacity-75">
          {left?.after ?? left?.before}
        </span>
        <span aria-hidden="true" className="w-4.75 shrink-0 text-center">
          {left?.kind === 'added' ? '+' : left?.kind === 'removed' ? '-' : ' '}
        </span>
        <code className="whitespace-pre">{left?.text.slice(1) || ' '}</code>
      </div>
    );
  }
  if (!split) {
    return lineContent(left, 'both', compact);
  }
  if (left?.kind === 'header') {
    return lineContent(left, 'before', compact);
  }
  return (
    <div className="grid grid-cols-2 [&>*+*]:ring-shadow-divider-start">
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
