import { NumberField as NumberFieldPrimitive } from '@base-ui/react/number-field';
import { memo, type ReactElement, useId } from 'react';
import { cn } from '../../lib/cn';

export const NumberField = memo(function NumberField({
  id,
  className,
  size = 'default',
  ...props
}: NumberFieldPrimitive.Root.Props & {
  size?: 'sm' | 'default' | 'lg';
}): ReactElement {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <NumberFieldPrimitive.Root
      className={cn('flex w-full flex-col items-start gap-2', className)}
      data-size={size}
      data-slot="number-field"
      id={fieldId}
      {...props}
    />
  );
});
