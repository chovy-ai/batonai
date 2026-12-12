import { type ChangeEvent, memo, type PointerEvent, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Paperclip } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface ComposerAttachButtonProps {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onSelectFiles: (files: readonly File[]) => void;
}

const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => {
  event.preventDefault();
};

export const ComposerAttachButton = memo(function ComposerAttachButton({
  label,
  disabled = false,
  onSelectFiles,
}: ComposerAttachButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleOpen = usePersistCallback(() => {
    inputRef.current?.click();
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length > 0) {
      onSelectFiles(files);
    }
    event.target.value = '';
  });

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        disabled={disabled}
        className="hidden"
        onChange={handleChange}
      />
      <SharedTooltipTrigger label={label} side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={label}
          onPointerDown={preventPointerFocus}
          onClick={handleOpen}
          className="size-8 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Paperclip className="size-4" />
        </Button>
      </SharedTooltipTrigger>
    </>
  );
});
