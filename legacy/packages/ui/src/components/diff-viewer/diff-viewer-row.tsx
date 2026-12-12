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
        <div className="flex min-h-7 items-center justify-between gap-2 bg-code-header px-3 text-caption text-faint-foreground">
          <code className="whitespace-pre font-mono">{left.text}</code>
          {headerMeta && <span className="shrink-0 text-stream-timestamp">{headerMeta}</span>}
        </div>
      );
    }
    return (
      <div
        data-kind={left?.kind}
        className={`flex ${left?.kind === 'context' ? 'min-h-6.5 [&>code]:translate-y-px [&>span:first-child]:translate-y-px' : 'min-h-5.5'} items-center ${compactLineColor[left?.kind ?? 'context']}`}
      >
        <span
          aria-hidden="true"
          className={`w-8.5 shrink-0 text-right text-caption ${left?.kind === 'context' ? 'text-faint-foreground' : 'opacity-85'}`}
        >
          {left?.after ?? left?.before}
        </span>
        <span aria-hidden="true" className="w-5.5 shrink-0 text-center">
          {left?.kind === 'added' ? '+' : left?.kind === 'removed' ? '-' : ' '}
        </span>
        <code className="whitespace-pre font-mono">{left?.text.slice(1) || ' '}</code>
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
        className={`flex min-h-6 items-center ${line?.kind === 'header' ? '-translate-y-1.25 px-2.5' : 'px-2'} ${palette[line?.kind ?? 'header']}`}
      >
        {line?.kind !== 'header' && (
          <span aria-hidden="true" className="w-3.5 shrink-0">
            {line?.kind === 'added' ? '+' : line?.kind === 'removed' ? '-' : ' '}
          </span>
        )}
        <code
          className={`whitespace-pre font-mono ${line?.kind === 'context' ? 'translate-y-0.5' : ''}`}
        >
          {line?.kind === 'header' ? line.text : line?.text.slice(1) || ' '}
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
      <code className="whitespace-pre px-1 font-mono">{line?.text || ' '}</code>
    </div>
  );
}
