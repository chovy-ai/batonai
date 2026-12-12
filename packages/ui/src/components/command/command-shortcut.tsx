import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CommandShortcut = memo(function CommandShortcut({
  className,
  ...props
}: ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'ms-auto shrink-0 font-sans text-xs font-medium tracking-widest text-secondary-label',
        className,
      )}
      data-slot="command-shortcut"
      {...props}
    />
  );
});
