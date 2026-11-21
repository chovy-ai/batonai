import { type ChangeEvent, type ClipboardEvent, type DragEvent, memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Plus, ShieldCheck } from '../../icons';
import { Button } from '../button/button';
import { MessageComposer } from '../message-composer/message-composer';
import { Textarea } from '../textarea/textarea';
import { ComposerAttachments } from './composer-attachments';
import { ComposerModelSetting } from './composer-model-setting';
import { ComposerReferenceMenu } from './composer-reference-menu';
import { ComposerSetting } from './composer-setting';
import { ComposerUsage } from './composer-usage';
import type { ConversationComposerProps } from './conversation-composer-types';
import { useComposerReferences } from './use-composer-references';

/** Composes a controlled draft with file, reference, conversation settings and submit controls. */
export const ConversationComposer = memo(function ConversationComposer({
  label,
  value,
  onValueChange,
  placeholder,
  readOnly = false,
  submitAction,
  secondaryAction,
  attachments,
  onFilesAdded,
  onRemoveAttachment,
  references,
  permission,
  model,
  agent,
  usage,
  feedback,
}: ConversationComposerProps) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const referencePicker = useComposerReferences({
    editorRef,
    references,
    value,
    onValueChange,
    readOnly,
  });
  const hasReferences = referencePicker.categories.length > 0;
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
  const addPastedFiles = usePersistCallback((event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (canAddFiles && event.clipboardData.files.length > 0) {
      event.preventDefault();
      onFilesAdded(Array.from(event.clipboardData.files));
    }
  });
  return (
    <MessageComposer
      label={label}
      appearance="dock"
      surfaceRef={surfaceRef}
      editor={
        <Textarea
          ref={editorRef}
          variant="dock"
          aria-label="消息"
          placeholder={placeholder}
          value={value}
          readOnly={readOnly}
          aria-autocomplete={hasReferences ? 'list' : undefined}
          aria-controls={
            referencePicker.open && referencePicker.groups.length > 0
              ? referencePicker.listId
              : undefined
          }
          aria-activedescendant={referencePicker.open ? referencePicker.activeOptionId : undefined}
          onChange={referencePicker.onChange}
          onSelect={referencePicker.onSelect}
          onKeyDown={referencePicker.onKeyDown}
          onCompositionStart={referencePicker.onCompositionStart}
          onCompositionEnd={referencePicker.onCompositionEnd}
          onPaste={addPastedFiles}
          onDragOver={allowFileDrop}
          onDrop={addDroppedFiles}
        />
      }
      attachments={
        attachments && attachments.length > 0 ? (
          <ComposerAttachments
            items={attachments}
            onRemove={onRemoveAttachment}
            readOnly={readOnly}
          />
        ) : undefined
      }
      tools={
        <div className="flex min-w-0 items-start gap-1 py-1">
          {(onFilesAdded || hasReferences || permission) && (
            <div className="flex min-h-7 min-w-0 max-w-1/2 shrink-0 items-center only:max-w-full">
              {(onFilesAdded || hasReferences) && (
                <div className="flex shrink-0 items-center [&>button>svg]:size-3.5">
                  {onFilesAdded && (
                    <>
                      <input
                        ref={pickerRef}
                        type="file"
                        multiple
                        hidden
                        disabled={!canAddFiles}
                        onChange={handleFileSelection}
                      />
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label="添加附件"
                        onClick={openPicker}
                        disabled={!canAddFiles}
                      >
                        <Plus aria-hidden="true" />
                      </Button>
                    </>
                  )}
                  {hasReferences && (
                    <ComposerReferenceMenu
                      {...referencePicker}
                      disabled={readOnly}
                      editorRef={editorRef}
                      anchorRef={surfaceRef}
                    />
                  )}
                </div>
              )}
              <ComposerSetting
                label="访问权限"
                selection={permission}
                readOnly={readOnly}
                icon={<ShieldCheck aria-hidden="true" className="size-4 shrink-0" />}
              />
            </div>
          )}
          {(usage || model || agent) && (
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-y-1">
              <div className="flex min-w-0 max-w-full items-center empty:hidden">
                {usage && <ComposerUsage {...usage} />}
                <ComposerModelSetting selection={model} readOnly={readOnly} />
              </div>
              <ComposerSetting
                label="智能体"
                selection={agent}
                readOnly={readOnly}
                optionIcon="only"
              />
            </div>
          )}
        </div>
      }
      submitAction={submitAction}
      secondaryAction={secondaryAction}
      feedback={feedback}
    />
  );
});
