import {
  type MouseEvent,
  memo,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Pencil, Quote, X } from '../../icons';
import { ContextChip } from '../context-chip/context-chip';
import { ContextChipAction } from '../context-chip/context-chip-action';
import { ContextChipLabel } from '../context-chip/context-chip-label';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { AssistantCitationCommentEditor } from './assistant-citation-comment-editor';
import { observeAssistantCitationCommentSource } from './assistant-citation-source';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  assistantCitationLabel,
} from './assistant-citation-types';
import { findAssistantCitationSourceAnchor } from './assistant-text-selection';

export interface AssistantCitationChipProps {
  readonly citation: AssistantCitation;
  readonly commentOpen?: boolean;
  readonly sourceAnchor?: AssistantCitationSourceAnchor;
  readonly editLabel?: string;
  readonly removeLabel?: string;
  readonly onJumpToSource?: (citation: AssistantCitation) => void;
  readonly onCommentOpenChange?: (open: boolean) => void;
  readonly onSaveComment?: (comment: string) => void;
  readonly onSaveAndSend?: (comment: string) => void;
  readonly onRemove?: () => void;
}

export const AssistantCitationChip = memo(function AssistantCitationChip({
  citation,
  commentOpen = false,
  sourceAnchor,
  editLabel,
  removeLabel = 'Remove citation',
  onJumpToSource,
  onCommentOpenChange,
  onSaveComment,
  onSaveAndSend,
  onRemove,
}: AssistantCitationChipProps) {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const [unavailableAnchor, setUnavailableAnchor] = useState<AssistantCitationSourceAnchor | null>(
    null,
  );
  const activeAnchor = sourceAnchor === unavailableAnchor ? undefined : sourceAnchor;

  const handleUnavailable = usePersistCallback(() => {
    if (sourceAnchor) {
      setUnavailableAnchor(sourceAnchor);
    }
  });

  useEffect(() => {
    if (!commentOpen || sourceAnchor === unavailableAnchor) {
      return;
    }
    const anchor = sourceAnchor ?? findAssistantCitationSourceAnchor(document, citation);
    if (!anchor) {
      return;
    }
    return observeAssistantCitationCommentSource({
      anchor,
      citation,
      onUnavailable: handleUnavailable,
    });
  }, [citation, commentOpen, sourceAnchor, unavailableAnchor]);

  const popupAnchor = useMemo(() => {
    if (!activeAnchor) {
      return undefined;
    }
    return {
      contextElement: activeAnchor.source,
      getBoundingClientRect: () => {
        const rects = activeAnchor.range.getClientRects();
        const rect = rects.item(rects.length - 1) ?? activeAnchor.range.getBoundingClientRect();
        const bounds = activeAnchor.source.getBoundingClientRect();
        const left = Math.min(Math.max(rect.left, bounds.left), bounds.right);
        const right = Math.max(Math.min(rect.right, bounds.right), left);
        return new DOMRect(left, rect.top, right - left, rect.height);
      },
    };
  }, [activeAnchor]);

  const handleJump = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onJumpToSource?.(citation);
  });

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    onCommentOpenChange?.(nextOpen);
  });

  const handleSave = usePersistCallback((comment: string) => {
    onSaveComment?.(comment);
    onCommentOpenChange?.(false);
    return true;
  });

  const handleSaveAndSend = usePersistCallback((comment: string) => {
    if (onSaveAndSend) {
      onSaveAndSend(comment);
    } else {
      onSaveComment?.(comment);
    }
    onCommentOpenChange?.(false);
    return true;
  });

  const handleCancel = usePersistCallback(() => {
    onCommentOpenChange?.(false);
  });

  const handleInitialFocus = usePersistCallback(() => {
    const input = inputRef.current;
    if (input) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
      input.scrollTop = input.scrollHeight;
    }
    return false;
  });

  const handleStopPointer = usePersistCallback((event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
  });

  const label = assistantCitationLabel(citation);
  const resolvedEditLabel =
    editLabel ?? (citation.comment ? 'Edit citation comment' : 'Add comment to citation');

  return (
    <ContextChip
      kind="citation"
      data-assistant-citation-chip="true"
      className="rounded-md bg-primary/10 px-2 py-0.5 text-xs"
    >
      <button
        type="button"
        onClick={handleJump}
        aria-label={`View cited assistant text: ${label}`}
        className="inline-flex min-w-0 cursor-pointer items-center gap-[0.25em] rounded-sm text-inherit no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
      >
        <Quote aria-hidden />
        <ContextChipLabel className="max-w-48">{label}</ContextChipLabel>
      </button>

      {onSaveComment && onCommentOpenChange ? (
        <Popover open={commentOpen} onOpenChange={handleOpenChange}>
          <PopoverTrigger
            aria-label={resolvedEditLabel}
            data-citation-comment-trigger="true"
            render={<ContextChipAction />}
          >
            <Pencil aria-hidden />
          </PopoverTrigger>
          <PopoverPopup
            side={activeAnchor ? 'bottom' : 'top'}
            align="end"
            anchor={popupAnchor}
            initialFocus={handleInitialFocus}
            aria-label={resolvedEditLabel}
            width="md"
            padding="compact"
            onPointerDown={handleStopPointer}
          >
            <AssistantCitationCommentEditor
              key={citation.id}
              citation={citation}
              inputRef={inputRef}
              onSubmit={handleSave}
              onSubmitAndSend={onSaveAndSend ? handleSaveAndSend : undefined}
              onCancel={handleCancel}
            />
          </PopoverPopup>
        </Popover>
      ) : null}

      {onRemove ? (
        <ContextChipAction aria-label={removeLabel} onClick={onRemove}>
          <X aria-hidden />
        </ContextChipAction>
      ) : null}
    </ContextChip>
  );
});
