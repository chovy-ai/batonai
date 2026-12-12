import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Search } from '../../icons';
import { Input, type InputProps } from '../input/input';
import { Spinner } from '../spinner/spinner';

export const MenuSearchInput = memo(function MenuSearchInput({
  busy = false,
  onKeyDown,
  ...props
}: Omit<InputProps, 'className' | 'size' | 'unstyled' | 'nativeInput'> & { busy?: boolean }) {
  const handleKeyDown: NonNullable<InputProps['onKeyDown']> = usePersistCallback((event) => {
    const { key, shiftKey, ctrlKey, altKey, metaKey } = event;
    const emptyHorizontal =
      (key === 'ArrowLeft' || key === 'ArrowRight') &&
      !(shiftKey || ctrlKey || altKey || metaKey) &&
      event.currentTarget.value === '';
    if (!emptyHorizontal && key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Escape') {
      event.stopPropagation();
    }
    onKeyDown?.(event);
  });

  return (
    <div className="block min-w-0 shrink-0 cursor-text px-2 pt-1.5 pb-1">
      <div className="relative -translate-y-px border-b border-border/70 pb-1.5 transition-colors focus-within:border-ring">
        {busy ? (
          <Spinner
            aria-hidden="true"
            size="md"
            tone="muted"
            className="pointer-events-none absolute top-1.5 left-0"
          />
        ) : (
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 left-0 size-4 shrink-0 text-muted-foreground/55"
          />
        )}
        <Input
          aria-label={props.placeholder}
          {...props}
          className="rounded-none bg-transparent text-sm [&_input]:h-6.5 [&_input]:ps-5 [&_input]:font-sans [&_input]:leading-6.5"
          size="sm"
          unstyled
          onKeyDown={handleKeyDown}
        />
      </div>
    </div>
  );
});
