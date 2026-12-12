import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { SquarePen, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ConversationProjectIcon } from './conversation-project-icon';

export interface ConversationDraftItemView {
  readonly draftId: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly preview?: string;
  readonly active: boolean;
  readonly jumpIndex?: number;
}

export interface ConversationDraftBlockProps {
  readonly drafts: readonly ConversationDraftItemView[];
  readonly emptyPreviewLabel: string;
  readonly discardLabel: string;
  readonly showJumpHints?: boolean;
  readonly onSelectDraft: (draftId: string) => void;
  readonly onDiscardDraft: (draftId: string) => void;
}

export const ConversationDraftBlock = memo(function ConversationDraftBlock({
  drafts,
  emptyPreviewLabel,
  discardLabel,
  showJumpHints = false,
  onSelectDraft,
  onDiscardDraft,
}: ConversationDraftBlockProps) {
  const handleSelect = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const draftId = event.currentTarget.dataset.draftId;
    if (draftId) {
      onSelectDraft(draftId);
    }
  });

  const handleDiscard = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const draftId = event.currentTarget.dataset.draftId;
    if (draftId) {
      onDiscardDraft(draftId);
    }
  });

  if (drafts.length === 0) {
    return null;
  }

  return (
    <div data-slot="conversation-draft-block" className="flex flex-col gap-1">
      {drafts.map((draft) => (
        <div
          key={draft.draftId}
          data-slot="conversation-draft-row"
          data-active={draft.active || undefined}
          className={cn(
            'group/draft relative flex items-start gap-2 rounded-lg px-(--baton-sidebar-row-content-inset) py-1.5 transition-colors',
            draft.active
              ? 'bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70'
              : 'bg-warning/4 text-sidebar-foreground hover:bg-warning/8',
          )}
        >
          <button
            type="button"
            data-draft-id={draft.draftId}
            onClick={handleSelect}
            className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 text-left outline-none"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <SquarePen className="size-3.5 shrink-0 text-warning-foreground" aria-hidden />
              {draft.projectTitle ? (
                <>
                  <ConversationProjectIcon
                    iconDataUrl={draft.projectIconDataUrl}
                    className="size-3.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-foreground">
                    {draft.projectTitle}
                  </span>
                </>
              ) : (
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-foreground">
                  {emptyPreviewLabel}
                </span>
              )}
              {showJumpHints && draft.jumpIndex ? (
                <Kbd className="shrink-0">{draft.jumpIndex}</Kbd>
              ) : null}
            </div>
            <div className="truncate pl-5 text-xs text-sidebar-muted-foreground">
              {draft.preview?.trim() || emptyPreviewLabel}
            </div>
          </button>

          <SharedTooltipTrigger label={discardLabel} side="right">
            <Button
              variant="ghost-muted"
              size="icon-micro"
              data-draft-id={draft.draftId}
              aria-label={discardLabel}
              onClick={handleDiscard}
              className="shrink-0 opacity-0 transition-opacity group-hover/draft:opacity-100 focus-visible:opacity-100"
            >
              <X className="size-3" />
            </Button>
          </SharedTooltipTrigger>
        </div>
      ))}
      <div aria-hidden className="mx-2.5 my-1.5 h-px bg-sidebar-border/60" />
    </div>
  );
});
