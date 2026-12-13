import { EditorContent, useEditor } from '@tiptap/react';
import { memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import {
  COMPOSER_EDITOR_ATTRIBUTES,
  COMPOSER_EDITOR_EXTENSIONS,
  type ComposerMentionDescriptor,
  collectMentionPaths,
  handleComposerPasteEvent,
  handleComposerPromptKeyDown,
  isComposerDocSynced,
  serializeComposerDoc,
  syncComposerEditorDomAttributes,
  toComposerEditorHtml,
} from './composer-editor-helpers';
import {
  type ComposerTriggerState,
  detectComposerTrigger,
  shouldCollapsePaste,
} from './composer-helpers';
import type { ComposerSendShortcut } from './composer-primary-actions-helpers';

export interface ComposerEditorProps {
  readonly value: string;
  readonly placeholder: string;
  readonly disabled?: boolean;
  readonly sendOnEnter?: boolean;
  readonly sendShortcut?: ComposerSendShortcut;
  readonly isEditing?: boolean;
  readonly mentionPaths?: readonly ComposerMentionDescriptor[];
  readonly skillNames?: readonly string[];
  readonly triggerMenuOpen?: boolean;
  readonly suggestionListId?: string;
  readonly activeSuggestionId?: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onAlternateSubmit?: () => void;
  readonly onRecallLatest?: () => boolean;
  readonly onCancelEdit?: () => void;
  readonly onMentionPathsChange?: (paths: readonly string[]) => void;
  readonly onTriggerChange?: (trigger: ComposerTriggerState | undefined) => void;
  readonly onTriggerNavigate?: (direction: 'up' | 'down' | 'accept' | 'close') => boolean;
  readonly onPasteLargeText?: (text: string) => void;
  readonly onPasteFiles?: (files: readonly File[]) => void;
  readonly className?: string;
}

const EMPTY_MENTIONS: readonly ComposerMentionDescriptor[] = [];
const EMPTY_SKILLS: readonly string[] = [];

export const ComposerEditor = memo(function ComposerEditor({
  value,
  placeholder,
  disabled = false,
  sendOnEnter = true,
  sendShortcut,
  isEditing = false,
  mentionPaths = EMPTY_MENTIONS,
  skillNames = EMPTY_SKILLS,
  triggerMenuOpen = false,
  suggestionListId,
  activeSuggestionId,
  onChange,
  onSubmit,
  onAlternateSubmit,
  onRecallLatest,
  onCancelEdit,
  onMentionPathsChange,
  onTriggerChange,
  onTriggerNavigate,
  onPasteLargeText,
  onPasteFiles,
  className,
}: ComposerEditorProps) {
  const syncingRef = useRef(false);
  const lastMentionsRef = useRef('');
  const triggerOpenRef = useRef(triggerMenuOpen);
  triggerOpenRef.current = triggerMenuOpen;
  const shortcutRef = useRef<ComposerSendShortcut>(
    sendShortcut ?? (sendOnEnter ? 'enter' : 'modifier_enter'),
  );
  shortcutRef.current = sendShortcut ?? (sendOnEnter ? 'enter' : 'modifier_enter');
  const isEditingRef = useRef(isEditing);
  isEditingRef.current = isEditing;
  const valueRef = useRef(value);
  valueRef.current = value;

  const emitChange = usePersistCallback(
    (nextText: string, cursorOffset: number, activeMentions: readonly string[]) => {
      onChange(nextText);
      onTriggerChange?.(detectComposerTrigger(nextText, cursorOffset));
      const serialized = activeMentions.join('\0');
      if (serialized !== lastMentionsRef.current) {
        lastMentionsRef.current = serialized;
        onMentionPathsChange?.(activeMentions);
      }
    },
  );
  const handleSubmit = usePersistCallback(() => onSubmit());
  const handleAlternateSubmit = usePersistCallback(() => onAlternateSubmit?.());
  const handleRecall = usePersistCallback(() => onRecallLatest?.() ?? false);
  const handleCancelEdit = usePersistCallback(() => onCancelEdit?.());
  const handleNavigate = usePersistCallback(
    (dir: 'up' | 'down' | 'accept' | 'close') => onTriggerNavigate?.(dir) ?? false,
  );
  const handleLargePaste = usePersistCallback((text: string) => onPasteLargeText?.(text));
  const handleFilesPaste = usePersistCallback((files: readonly File[]) => onPasteFiles?.(files));

  const editor = useEditor({
    extensions: COMPOSER_EDITOR_EXTENSIONS,
    content: toComposerEditorHtml(value, mentionPaths, skillNames),
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: { ...COMPOSER_EDITOR_ATTRIBUTES, 'aria-label': placeholder },
      handleKeyDown: (_view, event) =>
        handleComposerPromptKeyDown({
          event,
          triggerOpen: triggerOpenRef.current,
          sendShortcut: shortcutRef.current,
          isEmpty: valueRef.current.length === 0,
          isMultiline: valueRef.current.includes('\n'),
          isEditing: isEditingRef.current,
          onNavigate: handleNavigate,
          onSubmit: handleSubmit,
          onAlternateSubmit: onAlternateSubmit ? handleAlternateSubmit : undefined,
          onRecallLatest: onRecallLatest ? handleRecall : undefined,
          onCancelEdit: onCancelEdit ? handleCancelEdit : undefined,
        }),
      handlePaste: (_view, event) =>
        handleComposerPasteEvent(event, {
          onPasteFiles: onPasteFiles ? handleFilesPaste : undefined,
          onPasteLargeText: onPasteLargeText ? handleLargePaste : undefined,
          shouldCollapse: shouldCollapsePaste,
        }),
    },
    onUpdate: ({ editor: current }) => {
      if (syncingRef.current) {
        return;
      }
      const nextText = serializeComposerDoc(current.state.doc);
      const { from } = current.state.selection;
      const beforeCursor = current.state.doc.textBetween(0, from, '\n', '\n');
      emitChange(nextText, beforeCursor.length, collectMentionPaths(current.state.doc));
    },
  });

  useEffect(() => {
    if (!editor) {
      return;
    }
    editor.setEditable(!disabled);
    syncComposerEditorDomAttributes(editor.view.dom, {
      placeholder,
      disabled,
      suggestionListId,
      activeSuggestionId,
    });
  }, [activeSuggestionId, disabled, editor, placeholder, suggestionListId]);

  useEffect(() => {
    if (!editor || isComposerDocSynced(editor.state.doc, value, mentionPaths, skillNames)) {
      return;
    }
    const wasFocused = editor.isFocused;
    syncingRef.current = true;
    editor.commands.setContent(toComposerEditorHtml(value, mentionPaths, skillNames), {
      emitUpdate: false,
    });
    lastMentionsRef.current = collectMentionPaths(editor.state.doc).join('\0');
    syncingRef.current = false;
    if (wasFocused) {
      editor.commands.focus('end');
    }
  }, [editor, mentionPaths, skillNames, value]);

  return (
    <div
      data-slot="composer-editor"
      className={cn(
        'relative grid w-full grid-cols-[minmax(0,1fr)] px-4 pt-3.5 pb-2 sm:pt-4',
        className,
      )}
    >
      <EditorContent editor={editor} className="col-start-1 row-start-1" />
      {!value ? (
        <div
          dir="auto"
          className="pointer-events-none col-start-1 row-start-1 text-start text-sm leading-relaxed text-placeholder select-none"
        >
          {placeholder}
        </div>
      ) : null}
    </div>
  );
});
