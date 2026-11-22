import { memo, useRef } from 'react';
import { Plus, ShieldCheck } from '../../icons';
import { Button } from '../button/button';
import { MessageComposer } from '../message-composer/message-composer';
import { Textarea } from '../textarea/textarea';
import { ComposerAttachments } from './composer-attachments';
import { ComposerModelSetting } from './composer-model-setting';
import { ComposerQuotePreview } from './composer-quote-preview';
import { ComposerReferenceMenu } from './composer-reference-menu';
import { ComposerSetting } from './composer-setting';
import { ComposerUsage } from './composer-usage';
import type { ConversationComposerProps } from './conversation-composer-types';
import { useComposerFileInput } from './use-composer-file-input';
import { useComposerReferences } from './use-composer-references';

/** Composes a controlled draft with file, reference, conversation settings and submit controls. */
export const ConversationComposer = memo(function ConversationComposer({
  label,
  editorRef: externalEditorRef,
  value,
  onValueChange,
  placeholder,
  readOnly = false,
  submitAction,
  secondaryAction,
  attachments,
  quote,
  quoteSource,
  onRemoveQuote,
  onFilesAdded,
  onRemoveAttachment,
  onFoldPaste,
  onRestorePaste,
  references,
  onReferenceSelect,
  permission,
  model,
  agent,
  serviceTier,
  usage,
  accessory,
  feedback,
}: ConversationComposerProps) {
  const localEditorRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = externalEditorRef ?? localEditorRef;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const referencePicker = useComposerReferences({
    editorRef,
    references,
    onReferenceSelect,
    value,
    onValueChange,
    readOnly,
  });
  const hasReferences = referencePicker.categories.length > 0;
  const { open, groups, listId, activeOptionId } = referencePicker;
  const {
    pickerRef,
    canAddFiles,
    openPicker,
    handleFileSelection,
    addDroppedFiles,
    allowFileDrop,
    handlePaste,
  } = useComposerFileInput({ readOnly, onFilesAdded, onFoldPaste });
  return (
    <MessageComposer
      label={label}
      appearance="dock"
      surfaceRef={surfaceRef}
      accessory={accessory}
      editor={
        <Textarea
          ref={editorRef}
          variant="dock"
          aria-label="消息"
          placeholder={placeholder}
          value={value}
          readOnly={readOnly}
          aria-autocomplete={hasReferences ? 'list' : undefined}
          aria-controls={open && groups.length > 0 ? listId : undefined}
          aria-activedescendant={open ? activeOptionId : undefined}
          onChange={referencePicker.onChange}
          onSelect={referencePicker.onSelect}
          onKeyDown={referencePicker.onKeyDown}
          onCompositionStart={referencePicker.onCompositionStart}
          onCompositionEnd={referencePicker.onCompositionEnd}
          onPaste={handlePaste}
          onDragOver={allowFileDrop}
          onDrop={addDroppedFiles}
        />
      }
      attachments={
        (quote || Boolean(attachments?.length)) && (
          <>
            {quote && (
              <ComposerQuotePreview
                key={quote}
                text={quote}
                source={quoteSource}
                onRemove={readOnly ? undefined : onRemoveQuote}
              />
            )}
            {attachments && (
              <ComposerAttachments
                items={attachments}
                onRemove={onRemoveAttachment}
                onRestorePaste={onRestorePaste}
                readOnly={readOnly}
              />
            )}
          </>
        )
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
                optionIcon="leading"
              />
            </div>
          )}
          {(usage || model || agent || serviceTier) && (
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-y-1">
              <div className="flex min-w-0 max-w-full items-center empty:hidden">
                {usage && <ComposerUsage {...usage} />}
                <ComposerModelSetting selection={model} readOnly={readOnly} />
              </div>
              <ComposerSetting label="服务档位" selection={serviceTier} readOnly={readOnly} />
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
