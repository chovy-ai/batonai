import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';

export const MenuRadioItemIndicator = memo(function MenuRadioItemIndicator({
  className,
  children,
  ...props
}: MenuPrimitive.RadioItemIndicator.Props) {
  return (
    <MenuPrimitive.RadioItemIndicator
      aria-hidden
      className={cn('flex shrink-0', className)}
      data-slot="menu-radio-item-indicator"
      {...props}
    >
      {children ?? <Check className="size-3.5" />}
    </MenuPrimitive.RadioItemIndicator>
  );
});
