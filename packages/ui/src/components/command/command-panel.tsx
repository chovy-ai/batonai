import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CommandPanel = memo(function CommandPanel({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'relative min-h-0 overflow-hidden rounded-t-xl not-has-[+[data-slot=command-footer]]:rounded-b-2xl bg-transparent **:data-[slot=scroll-area-scrollbar]:mt-2 [touch-action:pan-y]',
        className,
      )}
      {...props}
    />
  );
});
