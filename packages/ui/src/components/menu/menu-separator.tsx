import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const MenuSeparator = memo(function MenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      className={cn('mx-2 my-1 h-px bg-border forced-colors:bg-[GrayText]', className)}
      data-slot="menu-separator"
      {...props}
    />
  );
});
