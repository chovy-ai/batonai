import {
  type ChangeEvent,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type RefObject,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import {
  ASSISTANT_CITATION_MAX_COMMENT_LENGTH,
  type AssistantCitation,
} from './assistant-citation-types';

export interface AssistantCitationCommentEditorProps {
  readonly citation: AssistantCitation;
  readonly inputRef?: RefObject<HTMLTextAreaElement | null>;
  readonly placeholder?: string;
  readonly saveLabel?: string;
  readonly cancelLabel?: string;
  readonly shortenLabel?: string;
  readonly onSubmit: (comment: string) => void;
  readonly onSubmitAndSend?: (comment: string) => void;
  readonly onCancel: () => void;
  readonly onDraftChange?: (comment: string) => void;
}

export const AssistantCitationCommentEditor = memo(function AssistantCitationCommentEditor({
  citation,
  inputRef,
  placeholder = 'Add an optional comment…',
  saveLabel = 'Save',
  cancelLabel = 'Cancel',
  shortenLabel = 'Shorten comment',
  onSubmit,
  onSubmitAndSend,
  onCancel,
  onDraftChange,
}: AssistantCitationCommentEditorProps) {
  const [comment, setComment] = useState(citation.comment ?? '');
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? localRef;

  const commentTooLong = comment.length > ASSISTANT_CITATION_MAX_COMMENT_LENGTH;

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    const next = event.currentTarget.value;
    setComment(next);
    onDraftChange?.(next);
  });

  const handleSubmit = usePersistCallback(() => {
    if (comment.length <= ASSISTANT_CITATION_MAX_COMMENT_LENGTH) {
      onSubmit(comment);
    }
  });

  const handleSubmitAndSend = usePersistCallback(() => {
    if (comment.length <= ASSISTANT_CITATION_MAX_COMMENT_LENGTH) {
      (onSubmitAndSend ?? onSubmit)(comment);
    }
  });

  const handleEscapeKeyDown = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  });

  const handleTextareaKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    handleEscapeKeyDown(event);
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      if (event.metaKey || event.ctrlKey) {
        handleSubmitAndSend();
      } else {
        handleSubmit();
      }
    }
  });

  const preventPointerFocusLoss = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
  });

  return (
    <div data-citation-comment-editor="true">
      <textarea
        ref={textareaRef}
        aria-label="Comment on selected text"
        aria-description="Enter to save the citation comment; Command/Ctrl+Enter to save and send; Shift+Enter for a new line."
        aria-invalid={commentTooLong || undefined}
        placeholder={placeholder}
        rows={2}
        className="field-sizing-content block max-h-40 min-h-16 w-full resize-none bg-transparent px-1 py-1.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        value={comment}
        onChange={handleChange}
        onKeyDown={handleTextareaKeyDown}
      />
      {commentTooLong ? (
        <p role="status" className="pt-1 text-xs text-destructive">
          Comments can contain up to {ASSISTANT_CITATION_MAX_COMMENT_LENGTH.toLocaleString()}{' '}
          characters.
        </p>
      ) : null}
      <div className="mt-2 flex items-center justify-end gap-2">
        <Button
          variant="outline"
          size="xs"
          tabIndex={-1}
          onPointerDown={preventPointerFocusLoss}
          onClick={onCancel}
          onKeyDown={handleEscapeKeyDown}
        >
          {cancelLabel}
        </Button>
        <Button
          size="xs"
          disabled={commentTooLong}
          onPointerDown={preventPointerFocusLoss}
          onClick={handleSubmit}
          onKeyDown={handleEscapeKeyDown}
        >
          {commentTooLong ? shortenLabel : saveLabel}
        </Button>
      </div>
    </div>
  );
});
