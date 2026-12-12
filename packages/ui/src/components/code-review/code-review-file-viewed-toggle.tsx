import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';

export interface CodeReviewFileViewedToggleProps {
  readonly path: string;
  readonly viewed: boolean;
  readonly label: string;
  readonly onToggle: (path: string, viewed: boolean) => void;
}

export const CodeReviewFileViewedToggle = memo(function CodeReviewFileViewedToggle({
  path,
  viewed,
  label,
  onToggle,
}: CodeReviewFileViewedToggleProps) {
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onToggle(path, !viewed);
  });

  return (
    <button
      type="button"
      aria-pressed={viewed}
      onClick={handleClick}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-2xs select-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        viewed ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-3.5 items-center justify-center rounded-xs border',
          viewed
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-input bg-background',
        )}
      >
        {viewed ? <Check className="size-2.5" /> : null}
      </span>
      <span>{label}</span>
    </button>
  );
});
