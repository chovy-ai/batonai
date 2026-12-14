import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { memo } from 'react';

export const PopoverClose = memo(function PopoverClose({ ...props }: PopoverPrimitive.Close.Props) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
});
