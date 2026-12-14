import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { GROUP_LABEL_CLASS_NAME } from './autocomplete-shared';

export const AutocompleteGroupLabel = memo(function AutocompleteGroupLabel({
  className,
  ...props
}: AutocompletePrimitive.GroupLabel.Props) {
  return (
    <AutocompletePrimitive.GroupLabel
      className={cn(GROUP_LABEL_CLASS_NAME, className)}
      data-slot="autocomplete-group-label"
      {...props}
    />
  );
});
