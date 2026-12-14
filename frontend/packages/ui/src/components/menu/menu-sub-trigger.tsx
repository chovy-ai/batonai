import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { forcedColorsHighlightClassName } from './menu-shared';

const forcedColorsOpenSubmenuClassName =
  'forced-colors:data-popup-open:bg-[Highlight]! forced-colors:data-popup-open:text-[HighlightText]! forced-colors:data-popup-open:forced-color-adjust-none forced-colors:data-popup-open:[&_*]:text-[HighlightText]! forced-colors:data-popup-open:[&_[data-slot=kbd]]:bg-transparent!';

export const MenuSubTrigger = memo(function MenuSubTrigger({
  className,
  inset,
  density = 'default',
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & {
  inset?: boolean;
  density?: 'default' | 'touch';
}) {
  return (
    <MenuPrimitive.SubmenuTrigger
      className={cn(
        // Exclude the last SVG so leading-icon margin rules cannot remove the chevron's ms-auto alignment.
        "[&>svg:not(:last-child)]:-mx-0.5 flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-2 py-1 text-base text-foreground outline-none data-disabled:cursor-not-allowed data-disabled:pointer-events-none data-highlighted:bg-accent data-popup-open:bg-accent data-inset:ps-8 data-highlighted:text-accent-foreground data-popup-open:text-accent-foreground data-disabled:opacity-64 sm:min-h-7 sm:text-sm [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground [&>svg:not(:last-child):not([class*='opacity-'])]:opacity-80 [&_svg]:pointer-events-none [&>svg]:shrink-0",
        density === 'touch' && 'min-h-10 sm:min-h-10',
        className,
        forcedColorsHighlightClassName,
        forcedColorsOpenSubmenuClassName,
      )}
      data-density={density}
      data-inset={inset}
      data-slot="menu-sub-trigger"
      {...props}
    >
      {children}
      <ChevronRight className="-me-0.5 ms-auto opacity-80" />
    </MenuPrimitive.SubmenuTrigger>
  );
});
