import {
  type AriaAttributes,
  type ChangeEvent,
  type DragEvent,
  memo,
  useId,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Upload } from '../../icons';
import { cn } from '../../lib/cn';
import { type FileRejection, type FileRejectionReason, partitionFiles } from './dropzone-files';

export type { FileRejection, FileRejectionReason };

export interface DropzoneProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  onFilesAccepted: (files: File[]) => void;
  onFilesRejected?: (rejections: FileRejection[]) => void;
  accept?: readonly string[];
  multiple?: boolean;
  maxFiles?: number;
  maxSizeBytes?: number;
  title?: string;
  activeTitle?: string;
  description?: string;
  error?: string;
  size?: 'default' | 'compact';
  disabled?: boolean;
}

export const Dropzone = memo(function Dropzone({
  id,
  onFilesAccepted,
  onFilesRejected,
  accept,
  multiple = true,
  maxFiles,
  maxSizeBytes,
  title,
  activeTitle,
  description,
  error,
  size = 'default',
  disabled,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  ...aria
}: DropzoneProps) {
  const t = useTranslator(uiMessages);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const errorId = useId();
  const [dragging, setDragging] = useState(false);

  const processFiles = usePersistCallback((fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      return;
    }
    const { accepted, rejected } = partitionFiles([...fileList], {
      accept,
      multiple,
      maxFiles,
      maxSizeBytes,
    });
    if (accepted.length > 0) {
      onFilesAccepted(accepted);
    }
    if (rejected.length > 0) {
      onFilesRejected?.(rejected);
    }
  });

  const handleOpenPicker = usePersistCallback(() => {
    if (!disabled) {
      inputRef.current?.click();
    }
  });

  const handleInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    processFiles(event.currentTarget.files);
    event.currentTarget.value = '';
  });

  const handleDragEnter = usePersistCallback((event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (disabled) {
      return;
    }
    dragDepthRef.current += 1;
    setDragging(true);
  });

  const handleDragOver = usePersistCallback((event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (!disabled) {
      event.dataTransfer.dropEffect = 'copy';
    }
  });

  const handleDragLeave = usePersistCallback((event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  });

  const handleDrop = usePersistCallback((event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    if (!disabled) {
      processFiles(event.dataTransfer.files);
    }
  });

  const describedBy = [ariaDescribedBy, error ? errorId : undefined].filter(Boolean).join(' ');
  const isInvalid = Boolean(error) || ariaInvalid === true || ariaInvalid === 'true';

  return (
    <div data-slot="dropzone" className="min-w-0">
      <input
        ref={inputRef}
        type="file"
        accept={accept?.join(',')}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleInputChange}
        className="sr-only"
      />
      <button
        id={id}
        type="button"
        disabled={disabled}
        data-dragging={dragging ? '' : undefined}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy || undefined}
        onClick={handleOpenPicker}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        {...aria}
        className={cn(
          'flex w-full min-w-0 rounded-lg text-foreground motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground disabled:opacity-50 forced-colors:border forced-colors:border-dashed',
          size === 'compact'
            ? 'flex-row items-center gap-3 px-3 py-2.5 text-left'
            : 'flex-col items-center justify-center gap-2 px-4 py-6 text-center',
          dragging
            ? 'ring-shadow-accent bg-selection'
            : isInvalid
              ? 'ring-shadow-danger bg-card hover:bg-muted'
              : 'ring-shadow bg-card hover:bg-muted',
        )}
      >
        <Upload
          aria-hidden="true"
          size={size === 'compact' ? 16 : 20}
          className="shrink-0 text-muted-foreground"
        />
        <span className="grid min-w-0 gap-0.5">
          <span className="text-label font-medium">
            {dragging ? (activeTitle ?? t('dropzoneActiveTitle')) : (title ?? t('dropzoneTitle'))}
          </span>
          {description && <span className="text-caption text-muted-foreground">{description}</span>}
        </span>
      </button>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-caption wrap-anywhere text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});
