import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { detectShortcutPlatform } from '../../lib/shortcut';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import type { CodeReviewLineSide } from './code-review-view';
import { isCommentSubmitShortcut } from './comment-submit-shortcut';

export interface DiffCommentAnnotationProps {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
  readonly text?: string;
  readonly onTextChange?: (text: string) => void;
  readonly placeholder: string;
  readonly submitLabel: string;
  readonly cancelLabel: string;
  readonly shortcutHint?: string;
  readonly ariaLabel?: string;
  readonly pending?: boolean;
  readonly focusOnMount?: boolean;
  readonly onSubmit: (
    path: string,
    lineNumber: number,
    side: CodeReviewLineSide,
    body: string,
  ) => void;
  readonly onCancel: () => void;
}

export const DiffCommentAnnotation = memo(function DiffCommentAnnotation({
  path,
  lineNumber,
  side,
  text,
  onTextChange,
  placeholder,
  submitLabel,
  cancelLabel,
  shortcutHint,
  ariaLabel,
  pending = false,
  focusOnMount = true,
  onSubmit,
  onCancel,
}: DiffCommentAnnotationProps) {
  const [localDraft, setLocalDraft] = useState(() => text ?? '');
  const displayedText = onTextChange !== undefined ? (text ?? '') : localDraft;
  const trimmedText = displayedText.trim();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    if (!focusOnMount) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusOnMount]);

  const setDraft = usePersistCallback((next: string) => {
    if (onTextChange) {
      onTextChange(next);
    } else {
      setLocalDraft(next);
    }
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.currentTarget.value);
  });

  const handleFocus = usePersistCallback((event: FocusEvent<HTMLTextAreaElement>) => {
    const end = event.currentTarget.value.length;
    event.currentTarget.setSelectionRange(end, end);
  });

  const handleSubmit = usePersistCallback(() => {
    if (!trimmedText || pending) {
      return;
    }
    onSubmit(path, lineNumber, side, trimmedText);
    setDraft('');
  });

  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
  });

  const handleTextareaKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (isCommentSubmitShortcut(event, trimmedText, pending)) {
      event.preventDefault();
      handleSubmit();
    }
  });

  const defaultShortcut = `${detectShortcutPlatform() === 'mac' ? '⌘' : 'Ctrl'} + Enter to send`;

  return (
    <div
      data-diff-comment-annotation=""
      contentEditable={false}
      onPointerDown={handlePointerDown}
      className="px-3 py-2 font-sans text-foreground caret-foreground selection:bg-primary selection:text-primary-foreground"
    >
      <Textarea
        ref={textareaRef}
        value={displayedText}
        rows={3}
        size="sm"
        autoFocus={focusOnMount}
        placeholder={placeholder}
        aria-label={ariaLabel ?? `${placeholder} (${path}:${lineNumber})`}
        onChange={handleChange}
        onFocus={handleFocus}
        onKeyDown={handleTextareaKeyDown}
        className="min-h-16 resize-y text-xs"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <span className="me-auto text-3xs text-muted-foreground/70">
          {shortcutHint ?? defaultShortcut}
        </span>
        <Button size="xs" variant="ghost-muted" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          size="xs"
          variant="default"
          disabled={pending || trimmedText.length === 0}
          onClick={handleSubmit}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
});
