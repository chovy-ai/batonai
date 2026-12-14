import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const RadioGroup = memo(function RadioGroup({
  className,
  ...props
}: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      className={cn('flex flex-col gap-3', className)}
      data-slot="radio-group"
      {...props}
    />
  );
});
