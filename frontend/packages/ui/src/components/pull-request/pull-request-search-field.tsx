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
  /** Returns true when it acted on the value (e.g. opened a PR URL), which empties the field. */
  readonly onSubmit?: (value: string) => boolean | undefined;
  readonly className?: string;
}

export const PullRequestSearchField = memo(function PullRequestSearchField({
  value,
  busy = false,
  label,
  placeholder,
  onChange,
  onSubmit,
  className,
}: PullRequestSearchFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const submit = usePersistCallback((next: string) => {
    if (onSubmit?.(next) === true) {
      setDraft('');
    }
  });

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
    if ((event.nativeEvent as InputEvent).inputType === 'insertFromPaste') {
      submit(next);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (event.key === 'Enter' && !composing) {
      submit(event.currentTarget.value);
      return;
    }
    if (event.key !== 'Escape' || event.defaultPrevented) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    if (!composing && !event.currentTarget.value) {
      return;
    }
    event.stopPropagation();
    if (composing) {
      return;
    }
    setDraft('');
    onChange('');
  });

  return (
    <InputGroup className={cn('min-w-0 flex-1 **:[input]:h-9 sm:**:[input]:h-8', className)}>
      <InputGroupAddon>
        {busy ? (
          <Spinner aria-hidden className="size-4" />
        ) : (
          <Search aria-hidden className="size-4" />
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
