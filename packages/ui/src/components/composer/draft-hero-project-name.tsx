import { memo } from 'react';
import { cn } from '../../lib/cn';

export interface DraftHeroProjectNameProps {
  readonly value: string;
  readonly singleLine?: boolean;
  readonly className?: string;
}

export const DraftHeroProjectName = memo(function DraftHeroProjectName({
  value,
  singleLine = false,
  className,
}: DraftHeroProjectNameProps) {
  return (
    <span
      className={cn(
        'min-w-0',
        singleLine
          ? 'block truncate text-left'
          : 'line-clamp-2 whitespace-normal [overflow-wrap:anywhere]',
        className,
      )}
    >
      {value}
    </span>
  );
});
