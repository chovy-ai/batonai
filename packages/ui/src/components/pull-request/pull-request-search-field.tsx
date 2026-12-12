import { type ChangeEvent, type KeyboardEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Search } from '../../icons';
import { cn } from '../../lib/cn';
import { InputGroup } from '../input-group/input-group';
import { InputGroupAddon } from '../input-group/input-group-addon';
import { InputGroupInput } from '../input-group/input-group-input';
import { Spinner } from '../spinner/spinner';

export interface PullRequestSearchFieldProps {
  readonly value: string;
  readonly busy?: boolean;
  readonly label: string;
  readonly placeholder: string;
  readonly onChange: (value: string) => void;
  readonly className?: string;
}

export const PullRequestSearchField = memo(function PullRequestSearchField({
  value,
  busy = false,
  label,
  placeholder,
  onChange,
  className,
}: PullRequestSearchFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const handleFocus = usePersistCallback(() => {
    setDraft(value);
  });

  const handleBlur = usePersistCallback(() => {
    setDraft(null);
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const next = event.currentTarget.value;
    setDraft(next);
    onChange(next);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (event.key !== 'Escape' || event.defaultPrevented || composing) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    if (!event.currentTarget.value) {
      return;
    }
    event.stopPropagation();
    setDraft('');
    onChange('');
  });

  return (
    <InputGroup className={cn('min-w-0 flex-1 **:[input]:h-8', className)}>
      <InputGroupAddon>
        {busy ? (
          <Spinner aria-hidden className="size-3.5" />
        ) : (
          <Search aria-hidden className="size-3.5" />
        )}
      </InputGroupAddon>
      <InputGroupInput
        type="text"
        role="searchbox"
        value={draft ?? value}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={label}
      />
    </InputGroup>
  );
});
