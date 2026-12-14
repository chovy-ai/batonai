import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const ComboboxEmpty = memo(function ComboboxEmpty({
  className,
  ...props
}: ComboboxPrimitive.Empty.Props) {
  return (
    <ComboboxPrimitive.Empty
      className={cn(
        'not-empty:p-2 text-center text-base text-muted-foreground sm:text-sm',
        className,
      )}
      data-slot="combobox-empty"
      {...props}
    />
  );
});
