import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const PopoverTitle = memo(function PopoverTitle({
  className,
  ...props
}: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      className={cn('font-semibold text-sm leading-none', className)}
      data-slot="popover-title"
      {...props}
    />
  );
});
