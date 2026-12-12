import { NumberField as NumberFieldPrimitive } from '@base-ui/react/number-field';
import { memo, type ReactElement } from 'react';
import { cn } from '../../lib/cn';

export const NumberFieldInput = memo(function NumberFieldInput({
  className,
  ...props
}: NumberFieldPrimitive.Input.Props): ReactElement {
  return (
    <NumberFieldPrimitive.Input
      className={cn(
        'h-8.5 in-data-[size=lg]:h-9.5 in-data-[size=sm]:h-7.5 w-full min-w-0 grow bg-transparent in-data-[size=sm]:px-[calc(--spacing(2.5)-1px)] px-[calc(--spacing(3)-1px)] text-center tabular-nums in-data-[size=lg]:leading-9.5 in-data-[size=sm]:leading-7.5 leading-8.5 outline-none [transition:background-color_5000000s_ease-in-out_0s] sm:h-7.5 sm:in-data-[size=lg]:h-8.5 sm:in-data-[size=sm]:h-6.5 sm:in-data-[size=lg]:leading-8.5 sm:in-data-[size=sm]:leading-8.5 sm:leading-7.5',
        className,
      )}
      data-slot="number-field-input"
      {...props}
    />
  );
});
