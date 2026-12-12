import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const Kbd = memo(function Kbd({
  className,
  variant = 'default',
  ...props
}: ComponentProps<'kbd'> & {
  /** `outline` draws a physical key, so the hint stays distinct inside surrounding text. */
  variant?: 'default' | 'outline';
}) {
  return (
    <kbd
      className={cn(
        "pointer-events-none inline-flex h-5 min-w-5 select-none items-center justify-center gap-1 rounded-sm px-1 font-medium font-sans text-muted-foreground text-xs [&_svg:not([class*='size-'])]:size-3",
        variant === 'outline'
          ? 'border border-b-2 border-foreground/15 px-1.5'
          : 'bg-foreground/[0.07]',
        className,
      )}
      data-slot="kbd"
      {...props}
    />
  );
});
