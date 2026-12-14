import { memo, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { computeMatchSegments } from './command-palette-matcher';

export interface CommandPaletteHighlightProps {
  readonly text: string;
  readonly query: string;
  readonly active?: boolean;
  readonly className?: string;
}

export const CommandPaletteHighlight = memo(function CommandPaletteHighlight({
  text,
  query,
  active,
  className,
}: CommandPaletteHighlightProps) {
  const segments = useMemo(() => computeMatchSegments(text, query), [query, text]);

  return (
    <span className={className}>
      {segments.map((segment) =>
        segment.matched ? (
          <mark
            key={segment.key}
            className={cn(
              'bg-transparent font-semibold',
              active ? 'text-accent-foreground' : 'text-foreground',
            )}
          >
            {segment.text}
          </mark>
        ) : (
          <span key={segment.key}>{segment.text}</span>
        ),
      )}
    </span>
  );
});
