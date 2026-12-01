import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Pencil, Pin } from '../../icons';
import { cn } from '../../lib/cn';
import type { ConversationListItemProps } from './conversation-list-item-types';
import { InlineTitleEditor } from './inline-title-editor';

function renderTrailingMeta(
  statusBadge: ConversationListItemProps['statusBadge'],
  pinned: boolean,
  timestamp: string | undefined,
  hasActions: boolean,
) {
  if (!statusBadge && !timestamp && !pinned) {
    return null;
  }
  return (
    <span
      className={cn(
        'flex shrink-0 items-center gap-1 font-mono text-stream-timestamp text-muted-foreground tabular-nums motion-safe:transition-opacity',
        hasActions &&
          'group-hover/card:opacity-0 group-focus-within/card:opacity-0 group-data-actions-visible/card:opacity-0',
      )}
    >
      {statusBadge ?? (
        <>
          {pinned && <Pin className="size-3 shrink-0" aria-hidden="true" />}
          {timestamp && <span>{timestamp}</span>}
        </>
      )}
    </span>
  );
}

export const ConversationCardItem = memo(function ConversationCardItem({
  title,
  renaming = false,
  renameDisabled,
  onCommitRename,
  onCancelRename,
  projectBadge,
  projectName,
  timestamp,
  statusBadge,
  pinned = false,
  unread = false,
  draft = false,
  summary,
  meta,
  provider,
  actions,
  actionsVisible,
  selected,
  muted = false,
  onSelect,
  onOpenInNewTab,
  onDoubleClickTitle,
}: ConversationListItemProps) {
  const t = useTranslator(uiMessages);
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if ((event.metaKey || event.ctrlKey) && onOpenInNewTab) {
      event.preventDefault();
      onOpenInNewTab();
      return;
    }
    onSelect();
  });

  const handleMouseDown = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && onOpenInNewTab) {
      event.preventDefault();
    }
  });

  const handleAuxClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && onOpenInNewTab) {
      event.preventDefault();
      onOpenInNewTab();
    }
  });

  const handleDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!onDoubleClickTitle) {
      return;
    }
    event.preventDefault();
    onDoubleClickTitle();
  });

  const body = (
    <>
      <span className="flex h-5 min-w-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          {draft && (
            <Pencil
              className="size-3.5 shrink-0 text-warning-foreground"
              role="img"
              aria-label={t('conversationDraft')}
            />
          )}
          {projectBadge && <span className="flex shrink-0 items-center">{projectBadge}</span>}
          {projectName && (
            <span className="relative -top-[0.5px] truncate text-caption text-muted-foreground">
              {projectName}
            </span>
          )}
        </span>
        {renderTrailingMeta(statusBadge, pinned, timestamp, Boolean(actions))}
      </span>
      <span className="flex h-5 min-w-0 items-center gap-1.5">
        {unread && (
          <span
            className="size-2 shrink-0 rounded-full bg-accent"
            role="img"
            aria-label={t('conversationUnreadReply')}
          />
        )}
        {renaming ? (
          <InlineTitleEditor
            initialTitle={title}
            disabled={renameDisabled}
            onCommit={onCommitRename}
            onCancel={onCancelRename}
          />
        ) : (
          <span className="relative -top-[0.5px] truncate text-stream-title leading-5 font-medium text-foreground">
            {title}
          </span>
        )}
      </span>
      {(summary || meta || provider) && (
        <span className="flex h-4.5 min-w-0 items-center justify-between gap-2">
          <span className="min-w-0 flex-1 truncate text-caption text-muted-foreground">
            {summary || meta}
          </span>
          {provider && (
            <span className="relative -top-0.5 flex shrink-0 items-center gap-1.5 opacity-80 motion-safe:transition-opacity group-hover/card:opacity-100 group-data-selected/card:opacity-100">
              {provider}
            </span>
          )}
        </span>
      )}
    </>
  );

  return (
    <div
      data-slot="conversation-list-item"
      data-selected={selected || undefined}
      data-draft={draft || undefined}
      data-actions-visible={actionsVisible || undefined}
      className={cn(
        'baton-conversation-chrome group/card relative min-w-0 rounded-lg motion-safe:transition-colors hover:bg-secondary data-selected:bg-selection data-selected:hover:bg-selection-hover',
        muted && 'opacity-75 hover:opacity-100 data-selected:opacity-100',
        draft && 'bg-warning-surface/35',
      )}
    >
      {renaming ? (
        <div className="flex w-full min-w-0 flex-col gap-0.5 px-3 pt-2.25 pb-1.75 text-start">
          {body}
        </div>
      ) : (
        <button
          type="button"
          data-slot="conversation-list-open"
          aria-current={selected ? 'page' : undefined}
          onClick={handleClick}
          onMouseDown={handleMouseDown}
          onAuxClick={handleAuxClick}
          onDoubleClick={handleDoubleClick}
          className="flex w-full min-w-0 flex-col gap-0.5 rounded-lg px-3 pt-2.25 pb-1.75 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {body}
        </button>
      )}
      {actions && !renaming && (
        <div
          data-visible={actionsVisible || undefined}
          className="pointer-events-none absolute top-2 end-2 flex items-center gap-0.5 opacity-0 motion-safe:transition-opacity group-focus-within/card:pointer-events-auto group-focus-within/card:opacity-100 group-hover/card:pointer-events-auto group-hover/card:opacity-100 data-visible:pointer-events-auto data-visible:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100"
        >
          {actions}
        </div>
      )}
    </div>
  );
});
