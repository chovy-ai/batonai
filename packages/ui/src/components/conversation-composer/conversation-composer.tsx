import { memo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { MessageComposer } from '../message-composer/message-composer';
import { ComposerAttachments } from './composer-attachments';
import { ComposerEditHeader } from './composer-edit-header';
import { ComposerEditor } from './composer-editor';
import type { ComposerEditorHandle } from './composer-editor-types';
import { ComposerQuotePreview } from './composer-quote-preview';
import { ComposerToolsBar } from './composer-tools-bar';
import type { ConversationComposerProps } from './conversation-composer-types';
import { useComposerCommands } from './use-composer-commands';
import { useComposerFileInput } from './use-composer-file-input';
import { useComposerKeydown } from './use-composer-keydown';
import { useComposerPromptHistory } from './use-composer-prompt-history';
import { useComposerQuotes } from './use-composer-quotes';
import { useComposerReferences } from './use-composer-references';
import { useComposerSubmission } from './use-composer-submission';

/** Composes a controlled draft with file, reference, slash command, conversation settings and submit controls. */
export const ConversationComposer = memo(function ConversationComposer(
  props: ConversationComposerProps,
) {
  const t = useTranslator(uiMessages);
  const {
    editorRef: externalEditorRef,
    value,
    onValueChange,
    readOnly = false,
    attachments,
    onFilesAdded,
    onFoldPaste,
    references,
    onReferenceSelect,
    commands,
    onCommandSelect,
  } = props;
  const [expanded, setExpanded] = useState(false);
  const expand = usePersistCallback(() => setExpanded(true));
  const localEditorRef = useRef<ComposerEditorHandle>(null);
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
  const commandPicker = useComposerCommands({
    editorRef,
    commands,
    onCommandSelect,
    value,
    onValueChange,
    readOnly,
  });
  const { resolvedQuotes, canModifyQuotes, handleRemoveQuoteItem, handleClearQuotes } =
    useComposerQuotes({ ...props, readOnly });
  const hasReferences = referencePicker.categories.length > 0;
  const hasContext = Boolean(resolvedQuotes.length || attachments?.length);
  const hasDraft = value.trim().length > 0 || hasContext;
  const compact = Boolean(props.compact && !expanded && !hasDraft);
  const {
    pickerRef,
    canAddFiles,
    openPicker,
    handleFileSelection,
    addDroppedFiles,
    allowFileDrop,
    handlePaste,
  } = useComposerFileInput({ readOnly, onFilesAdded, onFoldPaste });
  const history = useComposerPromptHistory(
    editorRef,
    value,
    onValueChange,
    readOnly || hasContext || Boolean(props.editing),
    props.getPromptHistory,
  );
  const handleChange = usePersistCallback((event: ComposerEditorHandle) => {
    history.reset();
    referencePicker.onChange(event);
    commandPicker.onChange(event);
  });
  const handleSelect = usePersistCallback((event: ComposerEditorHandle) => {
    referencePicker.onSelect(event);
    commandPicker.onSelect(event);
  });
  const submission = useComposerSubmission(props, editorRef, readOnly);
  const handleKeyDown = useComposerKeydown(
    commandPicker,
    referencePicker,
    props.editing?.disabled ? undefined : props.editing?.onCancel,
    history.onKeyDown,
    submission.onKeyDown,
  );
  const handleCompositionStart = usePersistCallback(() => {
    referencePicker.onCompositionStart();
    commandPicker.onCompositionStart();
  });
  const handleCompositionEnd = usePersistCallback((event: ComposerEditorHandle) => {
    referencePicker.onCompositionEnd(event);
    commandPicker.onCompositionEnd(event);
  });
  const activePicker = commandPicker.open ? commandPicker : referencePicker;
  const activeDescendant = activePicker.open ? activePicker.activeOptionId : undefined;
  return (
    <MessageComposer
      label={props.label}
      appearance="dock"
      compact={compact}
      active={hasDraft}
      surfaceRef={surfaceRef}
      header={props.header}
      accessory={props.accessory}
      editor={
        <ComposerEditor
          ref={editorRef}
          leadingAdornment={props.editing ? <ComposerEditHeader {...props.editing} /> : undefined}
          variant={compact ? 'dock-compact' : 'dock'}
          onFocus={expand}
          aria-label={t('composerMessageLabel')}
          aria-description={props.editing?.label}
          placeholder={props.placeholder}
          value={value}
          readOnly={readOnly}
          aria-autocomplete={hasReferences || commandPicker.hasCommands ? 'list' : undefined}
          aria-controls={activeDescendant && activePicker.listId}
          aria-activedescendant={activeDescendant}
          onChange={handleChange}
          onSelect={handleSelect}
          onKeyDown={handleKeyDown}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onPasteCapture={handlePaste}
          onDragOver={allowFileDrop}
          onDropCapture={addDroppedFiles}
        />
      }
      attachments={
        hasContext && (
          <div className="grid min-w-0">
            {resolvedQuotes.length > 0 && (
              <div className="mb-2.5 min-w-0">
                <ComposerQuotePreview
                  items={resolvedQuotes}
                  onRemoveItem={canModifyQuotes ? handleRemoveQuoteItem : undefined}
                  onClearAll={canModifyQuotes ? handleClearQuotes : undefined}
                  onJumpToQuote={props.onJumpToQuote}
                />
              </div>
            )}
            {attachments && attachments.length > 0 && (
              <div className="mb-2.5 min-w-0">
                <ComposerAttachments
                  items={attachments}
                  onRetry={props.onRetryAttachment}
                  onRemove={props.onRemoveAttachment}
                  onRestorePaste={props.onRestorePaste}
                  readOnly={readOnly}
                />
              </div>
            )}
          </div>
        )
      }
      tools={
        <ComposerToolsBar
          readOnly={readOnly}
          editorRef={editorRef}
          surfaceRef={surfaceRef}
          pickerRef={pickerRef}
          canAddFiles={canAddFiles}
          hasFilesAction={Boolean(onFilesAdded)}
          openPicker={openPicker}
          handleFileSelection={handleFileSelection}
          hasCommands={commandPicker.hasCommands}
          commandPicker={commandPicker}
          hasReferences={hasReferences}
          referencePicker={referencePicker}
          model={props.model}
          serviceTier={props.serviceTier}
          agent={props.agent}
          usage={props.usage}
          permission={props.permission}
        />
      }
      submitAction={props.submitAction}
      secondaryAction={props.secondaryAction}
      stopAction={props.stopAction}
      shortcutKeys={submission.shortcutKeys}
      alternateKeys={submission.alternateKeys}
      editorHandlesShortcuts={Boolean(submission.onKeyDown)}
      shortcutAction={props.shortcutAction}
      feedback={props.feedback}
    />
  );
});
