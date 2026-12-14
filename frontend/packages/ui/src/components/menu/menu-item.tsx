import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { buttonVariants } from '../button/button-variants';
import { forcedColorsHighlightClassName } from './menu-shared';

export const MenuItem = memo(function MenuItem({
  className,
  inset,
  density = 'default',
  variant = 'default',
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean;
  density?: 'default' | 'touch';
  variant?: 'default' | 'destructive' | 'ghost';
}) {
  return (
    <MenuPrimitive.Item
      className={cn(
        "[&>svg]:-mx-0.5 flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1 text-base text-foreground outline-none data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-highlighted:bg-accent data-inset:ps-8 data-[variant=destructive]:text-destructive-foreground data-highlighted:text-accent-foreground data-disabled:opacity-64 sm:min-h-7 sm:text-sm [&>svg:not([class*='opacity-'])]:opacity-80 [&>svg:not([class*='size-'])]:size-4.5 sm:[&>svg:not([class*='size-'])]:size-4 [&>svg:not([class*='text-'])]:text-muted-foreground data-[variant=destructive]:[&>svg:not([class*='text-'])]:text-current [&>svg]:pointer-events-none [&>svg]:shrink-0",
        variant === 'ghost' &&
          buttonVariants({
            variant: 'ghost',
            size: 'compact',
            className: 'h-auto min-h-7 w-full sm:text-xs',
          }),
        density === 'touch' && 'min-h-10 sm:min-h-10',
        className,
        forcedColorsHighlightClassName,
      )}
      data-density={density}
      data-inset={inset}
      data-slot="menu-item"
      data-variant={variant}
      {...props}
    />
  );
});
