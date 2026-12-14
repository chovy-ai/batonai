import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo } from 'react';

export const ComboboxClear = memo(function ComboboxClear({
  className,
  ...props
}: ComboboxPrimitive.Clear.Props) {
  return <ComboboxPrimitive.Clear className={className} data-slot="combobox-clear" {...props} />;
});
