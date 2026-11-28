import { memo, type Ref } from 'react';
import { cn } from '../../lib/cn';

export const CodeBlockRow = memo(function CodeBlockRow({
  line,
  number,
  active,
  numbered,
  frameless,
  offset,
  highlightRef,
}: {
  line: string;
  number: number;
  active: boolean;
  numbered: boolean;
  frameless: boolean;
  offset?: number;
  highlightRef?: Ref<HTMLSpanElement>;
}) {
  return (
    <span
      ref={highlightRef}
      aria-current={active ? 'location' : undefined}
      className={cn(
        numbered ? 'flex min-w-max gap-3' : 'block',
        frameless && numbered && 'gap-4',
        active && 'bg-selection font-medium shadow-code-highlight',
        frameless && active && 'font-normal text-foreground',
        frameless && line.trimStart().startsWith('//') && 'text-faint-foreground',
        offset !== undefined && 'absolute inset-x-0 top-0',
      )}
      style={offset === undefined ? undefined : { transform: `translateY(${offset}px)` }}
    >
      {numbered && (
        <span
          aria-hidden="true"
          className={cn(
            'shrink-0 select-none text-right text-muted-foreground',
            frameless ? 'w-7.5 text-caption leading-6.25 text-faint-foreground' : 'w-11',
            active && 'text-subtle-foreground',
            frameless && active && 'font-semibold text-foreground',
          )}
        >
          {number}
        </span>
      )}
      <span className={frameless ? '-translate-y-px' : undefined}>{line || ' '}</span>
    </span>
  );
});
