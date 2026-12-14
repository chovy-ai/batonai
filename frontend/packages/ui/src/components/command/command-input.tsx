import { type ComponentProps, memo } from 'react';
import { Search } from '../../icons';
import { cn } from '../../lib/cn';
import { AutocompleteInput } from '../autocomplete/autocomplete-input';

export const CommandInput = memo(function CommandInput({
  className,
  placeholder,
  ...props
}: ComponentProps<typeof AutocompleteInput>) {
  return (
    <div className="px-[var(--baton-command-shell-inset)] py-1.5 [&_[data-slot=autocomplete-start-addon]]:ps-[calc(var(--baton-command-shell-inset)+0.0625rem)]">
      <AutocompleteInput
        autoFocus
        className={cn(
          'border-transparent! bg-transparent! shadow-none before:hidden has-focus-visible:ring-0 placeholder:text-placeholder *:data-[slot=autocomplete-input]:ps-9! sm:*:data-[slot=autocomplete-input]:ps-[calc(var(--baton-command-shell-inset)+1.5rem)]!',
          className,
        )}
        placeholder={placeholder}
        size="lg"
        startAddon={<Search className="translate-x-0.5 text-icon-muted" />}
        {...props}
      />
    </div>
  );
});
