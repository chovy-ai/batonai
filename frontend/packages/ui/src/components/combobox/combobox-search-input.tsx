import { type ComponentProps, memo } from 'react';
import { Search } from '../../icons';
import { ComboboxInput } from './combobox-input';

export const ComboboxSearchInput = memo(function ComboboxSearchInput(
  props: ComponentProps<typeof ComboboxInput>,
) {
  return (
    <div className="block min-w-0 shrink-0 cursor-text px-3 pt-2.5">
      <div className="relative -translate-y-px border-b border-border/70 pb-1.5 transition-colors focus-within:border-ring">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 left-0 size-4 shrink-0 text-muted-foreground/55"
        />
        <ComboboxInput
          aria-label={props.placeholder}
          {...props}
          className="flex w-full [&_input]:h-6.5 [&_input]:ps-5 [&_input]:font-sans [&_input]:leading-6.5"
          showTrigger={false}
          size="sm"
          unstyled
        />
      </div>
    </div>
  );
});
