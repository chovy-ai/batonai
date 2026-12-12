import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';

export const MenuGroup = memo(function MenuGroup(props: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="menu-group" {...props} />;
});
