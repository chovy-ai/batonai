import { Select as SelectPrimitive } from '@base-ui/react/select';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const SelectValue = memo(function SelectValue({
  className,
  ...props
}: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      className={cn('flex-1 truncate data-placeholder:text-placeholder', className)}
      data-slot="select-value"
      {...props}
    />
  );
});
