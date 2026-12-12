import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export const CommandFooterAction = memo(function CommandFooterAction({
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, 'size' | 'variant'>) {
  return (
    <Button
      {...props}
      variant="ghost-muted"
      size="xs"
      className={cn('h-auto px-2 text-xs hover:bg-transparent', className)}
    />
  );
});
