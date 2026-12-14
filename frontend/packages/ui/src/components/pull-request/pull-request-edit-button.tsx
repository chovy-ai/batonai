import { type ComponentProps, memo } from 'react';
import { Pencil } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export type PullRequestEditButtonProps = Omit<
  ComponentProps<typeof Button>,
  'children' | 'render' | 'size' | 'variant'
> & {
  readonly 'aria-label': string;
};

export const PullRequestEditButton = memo(function PullRequestEditButton({
  className,
  ...props
}: PullRequestEditButtonProps) {
  return (
    <span
      className={cn(
        'flex shrink-0 opacity-0 transition-opacity pointer-coarse:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none',
        className,
      )}
    >
      <Button {...props} size="icon-xs" variant="ghost-muted">
        <Pencil aria-hidden className="size-3" />
      </Button>
    </span>
  );
});
