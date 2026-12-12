import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';

export const MenuRadioGroup = memo(function MenuRadioGroup(props: MenuPrimitive.RadioGroup.Props) {
  return <MenuPrimitive.RadioGroup data-slot="menu-radio-group" {...props} />;
});
