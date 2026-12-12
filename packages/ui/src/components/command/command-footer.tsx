import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CommandFooter = memo(function CommandFooter({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'relative flex items-center justify-between gap-2 rounded-b-(--baton-radius-2xl-inner) border-t border-foreground/[0.07] bg-foreground/[0.025] px-[var(--baton-command-content-inset)] py-2.5 font-medium text-sm text-muted-foreground [&_[data-slot=kbd-group]]:font-sans [&_[data-slot=kbd]]:bg-foreground/[0.08] [&_[data-slot=kbd]]:text-foreground [&_[data-slot=kbd]]:ring-0',
        className,
      )}
      data-slot="command-footer"
      {...props}
    />
  );
});
