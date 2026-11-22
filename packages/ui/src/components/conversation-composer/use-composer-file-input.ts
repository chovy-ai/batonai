import { type ChangeEvent, type ClipboardEvent, type DragEvent, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ConversationComposerProps } from './conversation-composer-types';

export function useComposerFileInput({
  readOnly,
  onFilesAdded,
  onFoldPaste,
}: Pick<ConversationComposerProps, 'readOnly' | 'onFilesAdded' | 'onFoldPaste'>) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const canAddFiles = !readOnly && onFilesAdded !== undefined;
  const openPicker = usePersistCallback(() => pickerRef.current?.click());
  const handleFileSelection = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (canAddFiles && files.length > 0) {
      onFilesAdded(files);
    }
  });
  const addDroppedFiles = usePersistCallback((event: DragEvent<HTMLTextAreaElement>) => {
    if (event.dataTransfer.files.length > 0) {
      event.preventDefault();
      if (canAddFiles) {
        onFilesAdded(Array.from(event.dataTransfer.files));
      }
    }
  });
  const allowFileDrop = usePersistCallback((event: DragEvent<HTMLTextAreaElement>) => {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
    }
  });
  const handlePaste = usePersistCallback((event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (canAddFiles && event.clipboardData.files.length > 0) {
      event.preventDefault();
      onFilesAdded(Array.from(event.clipboardData.files));
    } else if (!readOnly && onFoldPaste?.(event.clipboardData.getData('text/plain'))) {
      event.preventDefault();
    }
  });
  return {
    pickerRef,
    canAddFiles,
    openPicker,
    handleFileSelection,
    addDroppedFiles,
    allowFileDrop,
    handlePaste,
  };
}
