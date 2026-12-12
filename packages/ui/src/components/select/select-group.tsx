import { Select as SelectPrimitive } from '@base-ui/react/select';
import { memo } from 'react';

export const SelectGroup = memo(function SelectGroup(props: SelectPrimitive.Group.Props) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
});
