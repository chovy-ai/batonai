import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';

export const MenuSub = memo(function MenuSub(props: MenuPrimitive.SubmenuRoot.Props) {
  return <MenuPrimitive.SubmenuRoot data-slot="menu-sub" {...props} />;
});
