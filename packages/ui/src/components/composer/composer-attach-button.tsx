import { type ChangeEvent, memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Plus } from '../../icons';
import { Button } from '../button/button';

export interface ComposerAttachButtonProps {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onSelectFiles: (files: readonly File[]) => void;
}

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
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={label}
        onClick={handleOpen}
        className="size-8 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <Plus className="size-4" />
      </Button>
    </>
  );
});
