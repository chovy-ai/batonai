import { type RefObject, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ComposerEditorHandle } from './composer-editor-types';

interface PromptPosition {
  readonly entries: readonly string[];
  readonly index: number;
}

function historyDirection(event: KeyboardEvent): number {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return 0;
  }
  return event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
}

function caretOnEdge(editor: ComposerEditorHandle, first: boolean): boolean {
  const { element, selectionStart, selectionEnd, value } = editor;
  if (!element || selectionStart !== selectionEnd) {
    return false;
  }
  if (first ? selectionStart === 0 : selectionEnd === value.length) {
    return true;
  }
  const rest = first ? value.slice(0, selectionStart) : value.slice(selectionEnd);
  if (rest.includes('\n')) {
    return false;
  }
  const selection = element.ownerDocument.getSelection();
  if (!selection?.isCollapsed || !selection.rangeCount || !element.contains(selection.anchorNode)) {
    return false;
  }
  const caret = selection.getRangeAt(0).getBoundingClientRect();
  const line = (
    first ? element.firstElementChild : element.lastElementChild
  )?.getBoundingClientRect();
  return Boolean(
    caret.height &&
      line &&
      (first ? caret.top - line.top : line.bottom - caret.bottom) < caret.height / 2,
  );
}

export function useComposerPromptHistory(
  editorRef: RefObject<ComposerEditorHandle | null>,
  value: string,
  onValueChange: (value: string) => void,
  disabled: boolean,
  getHistory?: () => readonly string[] | undefined,
) {
  const position = useRef<PromptPosition | null>(null);
  const pendingCaret = useRef<{ value: string; offset: number } | null>(null);
  const reset = usePersistCallback(() => {
    position.current = null;
  });
  useLayoutEffect(() => {
    const pending = pendingCaret.current;
    pendingCaret.current = null;
    if (pending?.value === value) {
      editorRef.current?.setSelectionRange(pending.offset, pending.offset);
    }
    if (position.current?.entries[position.current.index] !== value) {
      position.current = null;
    }
  }, [editorRef, value]);

  const onKeyDown = usePersistCallback((event: KeyboardEvent) => {
    const editor = editorRef.current;
    const direction = historyDirection(event);
    if (disabled || !editor || !direction || !caretOnEdge(editor, direction > 0)) {
      return;
    }
    const current = position.current;
    if (!current && (direction < 0 || editor.value)) {
      return;
    }
    const history = getHistory?.();
    if (!history?.length) {
      return;
    }
    const entries = current?.entries ?? history;
    const index = (current?.index ?? -1) + direction;
    const next = entries[index];
    if (next === undefined && index !== -1) {
      return;
    }
    const text = next ?? '';
    event.preventDefault();
    position.current = index < 0 ? null : { entries, index };
    const offset = text.length;
    if (text === value) {
      editor.setSelectionRange(offset, offset);
    } else {
      pendingCaret.current = { value: text, offset };
      onValueChange(text);
    }
  });
  return { onKeyDown, reset };
}
