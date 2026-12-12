import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';

export const MenuTrigger = memo(function MenuTrigger({
  className,
  children,
  ...props
}: MenuPrimitive.Trigger.Props) {
  return (
    <MenuPrimitive.Trigger className={className} data-slot="menu-trigger" {...props}>
      {children}
    </MenuPrimitive.Trigger>
  );
});
