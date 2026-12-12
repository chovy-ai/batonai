import { type ChangeEvent, memo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Eye, EyeOff } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';

export interface QuestionCustomInputProps {
  readonly value: string;
  readonly secret: boolean;
  readonly disabled: boolean;
  readonly placeholder: string;
  readonly revealLabel?: string;
  readonly hideLabel?: string;
  readonly onChange: (value: string) => void;
}

export const QuestionCustomInput = memo(function QuestionCustomInput({
  value,
  secret,
  disabled,
  placeholder,
  revealLabel = 'Show secret',
  hideLabel = 'Hide secret',
  onChange,
}: QuestionCustomInputProps) {
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value);
  });

  const handleToggleReveal = usePersistCallback(() => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? null;
    const end = input?.selectionEnd ?? null;
    setRevealed((prev) => !prev);
    if (input && start !== null && end !== null) {
      window.requestAnimationFrame(() => {
        input.focus({ preventScroll: true });
        input.setSelectionRange(start, end);
      });
    }
  });

  if (!secret) {
    return (
      <Input
        size="sm"
        type="text"
        disabled={disabled}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
      />
    );
  }

  return (
    <div className="relative flex items-center">
      <Input
        ref={inputRef}
        size="sm"
        type={revealed ? 'text' : 'password'}
        disabled={disabled}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        autoComplete="off"
        data-1p-ignore="true"
        data-lpignore="true"
        className="pr-8"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        disabled={disabled}
        aria-label={revealed ? hideLabel : revealLabel}
        onClick={handleToggleReveal}
        className="absolute right-1 size-6 text-muted-foreground hover:text-foreground"
      >
        {revealed ? (
          <EyeOff className="size-3.5" aria-hidden />
        ) : (
          <Eye className="size-3.5" aria-hidden />
        )}
      </Button>
    </div>
  );
});
