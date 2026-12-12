import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import {
  type ComposerTriggerState,
  detectComposerTrigger,
  shouldCollapsePaste,
} from './composer-helpers';

export interface ComposerEditorProps {
  readonly value: string;
  readonly placeholder: string;
  readonly disabled?: boolean;
  readonly sendOnEnter?: boolean;
  readonly triggerMenuOpen?: boolean;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onTriggerChange?: (trigger: ComposerTriggerState | undefined) => void;
  readonly onTriggerNavigate?: (direction: 'up' | 'down' | 'accept' | 'close') => boolean;
  readonly onPasteLargeText?: (text: string) => void;
  readonly onPasteFiles?: (files: readonly File[]) => void;
  readonly className?: string;
}

const STARTER_KIT_EXTENSIONS = [
  StarterKit.configure({
    heading: false,
    blockquote: false,
    bulletList: false,
    orderedList: false,
    listItem: false,
    horizontalRule: false,
    codeBlock: false,
  }),
];

const TRIGGER_KEY_MAP: Readonly<Record<string, 'up' | 'down' | 'accept' | 'close'>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  Enter: 'accept',
  Tab: 'accept',
  Escape: 'close',
};

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function toParagraphHtml(value: string): string {
  return value ? `<p>${escapeHtml(value).replace(/\n/g, '</p><p>')}</p>` : '';
}

function handlePromptKeyDown(
  event: KeyboardEvent,
  triggerOpen: boolean,
  sendOnEnter: boolean,
  onNavigate: (direction: 'up' | 'down' | 'accept' | 'close') => boolean,
  onSubmit: () => void,
): boolean {
  if (event.isComposing || event.keyCode === 229) {
    return false;
  }
  const triggerDir = triggerOpen ? TRIGGER_KEY_MAP[event.key] : undefined;
  if (triggerDir && onNavigate(triggerDir)) {
    event.preventDefault();
    return true;
  }
  const isModifier = event.metaKey || event.ctrlKey;
  if (event.key === 'Enter' && !event.shiftKey && (sendOnEnter || isModifier)) {
    event.preventDefault();
    onSubmit();
    return true;
  }
  return false;
}

export const ComposerEditor = memo(function ComposerEditor({
  value,
  placeholder,
  disabled = false,
  sendOnEnter = true,
  triggerMenuOpen = false,
  onChange,
  onSubmit,
  onTriggerChange,
  onTriggerNavigate,
  onPasteLargeText,
  onPasteFiles,
  className,
}: ComposerEditorProps) {
  const syncingRef = useRef(false);
  const triggerOpenRef = useRef(triggerMenuOpen);
  triggerOpenRef.current = triggerMenuOpen;
  const sendOnEnterRef = useRef(sendOnEnter);
  sendOnEnterRef.current = sendOnEnter;

  const emitChange = usePersistCallback((nextText: string, cursorOffset: number) => {
    onChange(nextText);
    onTriggerChange?.(detectComposerTrigger(nextText, cursorOffset));
  });
  const handleSubmit = usePersistCallback(() => onSubmit());
  const handleNavigate = usePersistCallback((dir: 'up' | 'down' | 'accept' | 'close') => {
    return onTriggerNavigate?.(dir) ?? false;
  });
  const handleLargePaste = usePersistCallback((text: string) => onPasteLargeText?.(text));
  const handleFilesPaste = usePersistCallback((files: readonly File[]) => onPasteFiles?.(files));

  const editor = useEditor({
    extensions: STARTER_KIT_EXTENSIONS,
    content: toParagraphHtml(value),
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': placeholder,
        'data-placeholder': placeholder,
        class:
          'min-h-[44px] max-h-52 overflow-y-auto px-3 pt-2.5 pb-1.5 text-sm leading-relaxed text-foreground outline-none whitespace-pre-wrap break-words',
      },
      handleKeyDown: (_view, event) =>
        handlePromptKeyDown(
          event,
          triggerOpenRef.current,
          sendOnEnterRef.current,
          handleNavigate,
          handleSubmit,
        ),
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
      const nextText = current.getText({ blockSeparator: '\n' });
      const { from } = current.state.selection;
      const beforeCursor = current.state.doc.textBetween(0, from, '\n', '\n');
      emitChange(nextText, beforeCursor.length);
    },
  });

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  useEffect(() => {
    if (!editor || editor.getText({ blockSeparator: '\n' }) === value) {
      return;
    }
    syncingRef.current = true;
    editor.commands.setContent(toParagraphHtml(value), { emitUpdate: false });
    syncingRef.current = false;
  }, [editor, value]);

  return (
    <div data-slot="composer-editor" className={cn('relative w-full', className)}>
      {!value ? (
        <div className="pointer-events-none absolute top-2.5 left-3 text-sm text-muted-foreground/70 select-none">
          {placeholder}
        </div>
      ) : null}
      <EditorContent editor={editor} />
    </div>
  );
});
