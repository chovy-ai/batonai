import { type ComponentProps, memo } from 'react';
import { Autocomplete } from '../autocomplete/autocomplete';

export const Command = memo(function Command({
  autoHighlight = 'always',
  keepHighlight = true,
  ...props
}: ComponentProps<typeof Autocomplete>) {
  return (
    <Autocomplete
      autoHighlight={autoHighlight}
      inline
      keepHighlight={keepHighlight}
      open
      {...props}
    />
  );
});
