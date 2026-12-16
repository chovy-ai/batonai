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
      {drafts.map((draft) => {
        const showJump = Boolean(showJumpHints && draft.jumpIndex);
        return (
          <div
            key={draft.draftId}
            data-slot="conversation-draft-row"
            data-active={draft.active || undefined}
            className={cn(
              'group/draft relative overflow-hidden rounded-md transition-colors',
              draft.active
                ? 'bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70 forced-colors:outline-2 forced-colors:outline-solid forced-colors:-outline-offset-2'
                : 'bg-warning/4 text-sidebar-foreground hover:bg-warning/8',
            )}
          >
            <button
              type="button"
              data-draft-id={draft.draftId}
              aria-current={draft.active ? 'page' : undefined}
              onClick={handleSelect}
              className="flex w-full min-w-0 cursor-pointer flex-col px-(--baton-sidebar-row-content-inset) py-(--baton-sidebar-content-inset) text-left outline-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <div className="flex h-5 min-w-0 items-center gap-1.5">
                <SquarePen className="size-3 shrink-0 text-warning-foreground" aria-hidden />
                {draft.projectTitle ? (
                  <>
                    <ConversationProjectIcon
                      title={draft.projectTitle}
                      iconDataUrl={draft.projectIconDataUrl}
                      className="size-4 shrink-0"
                    />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-secondary-label">
                      {draft.projectTitle}
                    </span>
                  </>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-secondary-label">
                    {emptyPreviewLabel}
                  </span>
                )}
                <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-end">
                  {showJump ? (
                    <Kbd aria-hidden data-jump-hint>
                      {draft.jumpIndex}
                    </Kbd>
                  ) : null}
                </span>
              </div>
              <div className="mt-0.5 truncate text-start text-sm font-medium text-foreground/90">
                {draft.preview?.trim() || emptyPreviewLabel}
              </div>
            </button>

            {!showJump ? (
              <span className="pointer-events-none absolute top-(--baton-sidebar-content-inset) right-(--baton-sidebar-row-content-inset) flex h-5 items-center opacity-0 transition-opacity group-hover/draft:pointer-events-auto group-hover/draft:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
                <SharedTooltipTrigger label={discardLabel} side="right">
                  <Button
                    variant="ghost-muted"
                    size="icon-micro"
                    data-draft-id={draft.draftId}
                    aria-label={discardLabel}
                    onClick={handleDiscard}
                  >
                    <X className="size-3" />
                  </Button>
                </SharedTooltipTrigger>
              </span>
            ) : null}
          </div>
        );
      })}
      <div
        aria-hidden
        data-slot="sidebar-draft-divider"
        className="mx-2.5 my-1.5 h-px bg-sidebar-border/60"
      />
    </div>
  );
});
