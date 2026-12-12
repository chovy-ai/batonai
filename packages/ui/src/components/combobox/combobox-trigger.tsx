import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo } from 'react';

export const ComboboxTrigger = memo(function ComboboxTrigger({
  className,
  children,
  ...props
}: ComboboxPrimitive.Trigger.Props) {
  return (
    <ComboboxPrimitive.Trigger className={className} data-slot="combobox-trigger" {...props}>
      {children}
    </ComboboxPrimitive.Trigger>
  );
});
