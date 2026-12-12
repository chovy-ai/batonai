import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const KbdGroup = memo(function KbdGroup({ className, ...props }: ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn('inline-flex items-center gap-1', className)}
      data-slot="kbd-group"
      {...props}
    />
  );
});
