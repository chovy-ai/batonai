import { type ChangeEvent, type ComponentProps, memo, type ReactNode, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from './button';

/** Native file chooser with a shared button. The input resets after every choice
 * so a removed or failed file can be selected again; no upload IO happens here.
 */
export const FilePickerButton = memo(function FilePickerButton({
  label,
  icon,
  onFilesAdded,
  disabled = false,
  accept,
  multiple = true,
  size = 'icon-sm',
  variant = 'subtle',
}: {
  readonly label: string;
  readonly icon: ReactNode;
  readonly onFilesAdded: (files: readonly File[]) => void;
  readonly disabled?: boolean;
  readonly accept?: string;
  readonly multiple?: boolean;
  readonly size?: ComponentProps<typeof Button>['size'];
  readonly variant?: ComponentProps<typeof Button>['variant'];
}) {
  const input = useRef<HTMLInputElement>(null);
  const open = usePersistCallback(() => input.current?.click());
  const selected = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!disabled && files.length > 0) {
      onFilesAdded(files);
    }
  });
  return (
    <span className="inline-flex shrink-0">
      <Button aria-label={label} size={size} variant={variant} disabled={disabled} onClick={open}>
        {icon}
      </Button>
      <input
        ref={input}
        type="file"
        aria-label={label}
        hidden
        multiple={multiple}
        accept={accept}
        disabled={disabled}
        onChange={selected}
      />
    </span>
  );
});
