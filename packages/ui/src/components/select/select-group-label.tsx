import { Select as SelectPrimitive } from '@base-ui/react/select';
import { memo } from 'react';

export const SelectGroupLabel = memo(function SelectGroupLabel(
  props: SelectPrimitive.GroupLabel.Props,
) {
  return (
    <SelectPrimitive.GroupLabel
      className="px-2 py-1.5 font-medium text-muted-foreground text-xs"
      data-slot="select-group-label"
      {...props}
    />
  );
});
