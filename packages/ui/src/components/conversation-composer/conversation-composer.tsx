import {
  type ChangeEvent,
  type CompositionEvent,
  type KeyboardEvent,
  memo,
  type SyntheticEvent,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { MessageComposer } from '../message-composer/message-composer';
import { ComposerAttachments } from './composer-attachments';
import { ComposerEditor } from './composer-editor';
import { ComposerQuotePreview } from './composer-quote-preview';
import { ComposerToolsBar } from './composer-tools-bar';
import type { ConversationComposerProps } from './conversation-composer-types';
import { useComposerCommands } from './use-composer-commands';
import { useComposerFileInput } from './use-composer-file-input';
import { useComposerQuotes } from './use-composer-quotes';
import { useComposerReferences } from './use-composer-references';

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
  const hasCommands = Boolean(commands?.length);
  const hasDraft =
    value.trim().length > 0 || resolvedQuotes.length > 0 || Boolean(attachments?.length);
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
  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    referencePicker.onChange(event);
    commandPicker.onChange(event);
  });
  const handleSelect = usePersistCallback((event: SyntheticEvent<HTMLTextAreaElement>) => {
    referencePicker.onSelect(event);
    commandPicker.onSelect(event);
  });
  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (commandPicker.open) {
      commandPicker.onKeyDown(event);
    }
    if (!event.defaultPrevented) {
      referencePicker.onKeyDown(event);
    }
  });
  const handleCompositionStart = usePersistCallback(() => {
    referencePicker.onCompositionStart();
    commandPicker.onCompositionStart();
  });
  const handleCompositionEnd = usePersistCallback(
    (event: CompositionEvent<HTMLTextAreaElement>) => {
      referencePicker.onCompositionEnd(event);
      commandPicker.onCompositionEnd(event);
    },
  );
  const activeControls = commandPicker.open
    ? commandPicker.listId
    : referencePicker.open && referencePicker.groups.length > 0
      ? referencePicker.listId
      : undefined;
  const activeDescendant = commandPicker.open
    ? commandPicker.activeOptionId
    : referencePicker.open
      ? referencePicker.activeOptionId
      : undefined;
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
          running={props.submitAction.intent === 'stop'}
          ref={editorRef}
          variant={compact || !props.header ? 'dock-compact' : 'dock'}
          onFocus={expand}
          aria-label={t('composerMessageLabel')}
          placeholder={props.placeholder}
          value={value}
          readOnly={readOnly}
          aria-autocomplete={hasReferences || hasCommands ? 'list' : undefined}
          aria-controls={activeControls}
          aria-activedescendant={activeDescendant}
          onChange={handleChange}
          onSelect={handleSelect}
          onKeyDown={handleKeyDown}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onPaste={handlePaste}
          onDragOver={allowFileDrop}
          onDrop={addDroppedFiles}
        />
      }
      attachments={
        (resolvedQuotes.length > 0 || Boolean(attachments?.length)) && (
          <div className="grid min-w-0">
            {resolvedQuotes.length > 0 && (
              <div className="mb-2 min-w-0">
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
          hasCommands={hasCommands}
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
      feedback={props.feedback}
    />
  );
});
