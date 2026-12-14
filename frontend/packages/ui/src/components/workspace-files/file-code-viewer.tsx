import { memo, useMemo } from 'react';
import { cn } from '../../lib/cn';

export interface FileCodeViewerProps {
  readonly text: string;
  readonly wordWrap: boolean;
}

export const FileCodeViewer = memo(function FileCodeViewer({
  text,
  wordWrap,
}: FileCodeViewerProps) {
  const lines = useMemo(() => text.split('\n'), [text]);

  return (
    <div
      data-slot="file-code-viewer"
      className={cn('bg-background py-2 font-mono text-xs', wordWrap ? 'min-w-0' : 'min-w-max')}
    >
      {lines.map((line, index) => (
        <div
          key={`${index + 1}-${line.slice(0, 12)}`}
          className="flex px-3 leading-5 hover:bg-accent/30"
        >
          <span
            aria-hidden="true"
            className="mr-3 w-11 shrink-0 select-none border-r border-border/30 pr-3 text-right text-muted-foreground tabular-nums"
          >
            {index + 1}
          </span>
          <span
            className={cn(
              'flex-1 text-foreground',
              wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
            )}
          >
            {line || ' '}
          </span>
        </div>
      ))}
    </div>
  );
});
