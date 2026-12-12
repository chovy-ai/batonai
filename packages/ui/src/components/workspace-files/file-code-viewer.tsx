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
      role="listbox"
      data-slot="file-code-viewer"
      className="min-h-0 flex-1 overflow-auto bg-code-background font-mono text-xs"
    >
      <div className="min-w-max py-2">
        {lines.map((line, index) => (
          <div
            key={`${index + 1}-${line.slice(0, 12)}`}
            className="flex px-3 leading-5 hover:bg-accent/30"
          >
            <span className="mr-4 w-10 shrink-0 select-none text-right text-muted-foreground/60 tabular-nums">
              {index + 1}
            </span>
            <span
              className={cn(
                'flex-1 text-code-foreground',
                wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
              )}
            >
              {line || ' '}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});
