import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const DialogFooter = memo(function DialogFooter({
  className,
  variant = 'default',
  ...props
}: ComponentProps<'div'> & {
  variant?: 'default' | 'bare';
}) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 px-6 sm:flex-row sm:flex-wrap sm:justify-end sm:rounded-b-(--baton-radius-2xl-inner)',
        variant === 'default' && 'border-t bg-muted/72 py-4',
        variant === 'bare' && 'py-4',
        className,
      )}
      data-slot="dialog-footer"
      {...props}
    />
  );
});
