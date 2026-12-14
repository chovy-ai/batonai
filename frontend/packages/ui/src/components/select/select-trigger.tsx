import { Select as SelectPrimitive } from '@base-ui/react/select';
import type { VariantProps } from 'class-variance-authority';
import { memo, type ReactNode } from 'react';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { selectTriggerVariants } from './select-shared';

export const SelectTrigger = memo(function SelectTrigger({
  className,
  size = 'default',
  variant = 'default',
  children,
  icon,
  ...props
}: SelectPrimitive.Trigger.Props &
  VariantProps<typeof selectTriggerVariants> & { icon?: ReactNode }) {
  return (
    <SelectPrimitive.Trigger
      className={cn(selectTriggerVariants({ size, variant }), className)}
      data-slot="select-trigger"
      {...props}
    >
      {children}
      <SelectPrimitive.Icon data-slot="select-icon">
        {icon ?? <ChevronDown className="-me-1 size-3.5 opacity-70" />}
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
});
