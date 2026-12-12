import { EditorContent, useEditor } from '@tiptap/react';
import { memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import {
  COMPOSER_EDITOR_ATTRIBUTES,
  COMPOSER_EDITOR_EXTENSIONS,
  type ComposerMentionDescriptor,
  collectMentionPaths,
  handleComposerPromptKeyDown,
  serializeComposerDoc,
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
  readonly triggerMenuOpen?: boolean;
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

export const ComposerEditor = memo(function ComposerEditor({
  value,
  placeholder,
  disabled = false,
  sendOnEnter = true,
  sendShortcut,
  isEditing = false,
  mentionPaths = EMPTY_MENTIONS,
  triggerMenuOpen = false,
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
    content: toComposerEditorHtml(value, mentionPaths),
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        ...COMPOSER_EDITOR_ATTRIBUTES,
        'aria-label': placeholder,
        'data-placeholder': placeholder,
      },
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
      handlePaste: (_view, event) => {
        const clipboard = event.clipboardData;
        if (!clipboard) {
          return false;
        }
        const files = Array.from(clipboard.files ?? []);
        if (files.length > 0 && onPasteFiles) {
          event.preventDefault();
          handleFilesPaste(files);
          return true;
        }
        const text = clipboard.getData('text/plain');
        if (text && shouldCollapsePaste(text) && onPasteLargeText) {
          event.preventDefault();
          handleLargePaste(text);
          return true;
        }
        return false;
      },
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
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  useEffect(() => {
    if (!editor) {
      return;
    }
    const currentText = serializeComposerDoc(editor.state.doc);
    const currentMentions = collectMentionPaths(editor.state.doc);
    const expectedMentions = mentionPaths
      .map((item) => item.path)
      .filter((path) => value.includes(`@${path}`));
    const mentionsSynced =
      currentMentions.length === expectedMentions.length &&
      currentMentions.every((path, idx) => path === expectedMentions[idx]);
    if (currentText === value && mentionsSynced) {
      return;
    }
    syncingRef.current = true;
    editor.commands.setContent(toComposerEditorHtml(value, mentionPaths), { emitUpdate: false });
    lastMentionsRef.current = collectMentionPaths(editor.state.doc).join('\0');
    syncingRef.current = false;
  }, [editor, mentionPaths, value]);

  return (
    <div data-slot="composer-editor" className={cn('relative w-full', className)}>
      {!value ? (
        <div className="pointer-events-none absolute top-3.5 left-4 text-sm text-placeholder select-none">
          {placeholder}
        </div>
      ) : null}
      <EditorContent editor={editor} />
    </div>
  );
});
