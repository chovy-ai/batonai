import { NumberField as NumberFieldPrimitive } from '@base-ui/react/number-field';
import { memo, type ReactElement } from 'react';
import { Plus } from '../../icons';
import { cn } from '../../lib/cn';

export const NumberFieldIncrement = memo(function NumberFieldIncrement({
  className,
  ...props
}: NumberFieldPrimitive.Increment.Props): ReactElement {
  return (
    <NumberFieldPrimitive.Increment
      className={cn(
        'relative flex shrink-0 cursor-pointer items-center justify-center rounded-e-(--baton-radius-lg-inner) in-data-[size=sm]:px-[calc(--spacing(2.5)-1px)] px-[calc(--spacing(3)-1px)] transition-colors pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 hover:bg-accent',
        className,
      )}
      data-slot="number-field-increment"
      {...props}
    >
      <Plus />
    </NumberFieldPrimitive.Increment>
  );
});
