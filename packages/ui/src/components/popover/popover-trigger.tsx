import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { memo } from 'react';

export const PopoverTrigger = memo(function PopoverTrigger({
  className,
  children,
  ...props
}: PopoverPrimitive.Trigger.Props) {
  return (
    <PopoverPrimitive.Trigger className={className} data-slot="popover-trigger" {...props}>
      {children}
    </PopoverPrimitive.Trigger>
  );
});
