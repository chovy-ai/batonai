import { memo } from 'react';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';
import { ConversationCardItem } from './conversation-card-item';
import { ConversationCompactItem } from './conversation-compact-item';
import type { ConversationListItemProps } from './conversation-list-item-types';

export type { ConversationListItemProps } from './conversation-list-item-types';

export const ConversationListItem = memo(function ConversationListItem(
  props: ConversationListItemProps,
) {
  if (props.muted) {
    return <ConversationCompactItem {...props} />;
  }
  const isCardLayout = Boolean(
    props.projectName || props.projectBadge || props.meta || props.provider || props.timestamp,
  );
  if (isCardLayout) {
    return <ConversationCardItem {...props} />;
  }

  const {
    title,
    summary,
    leading,
    trailing,
    actions,
    actionsVisible,
    selected,
    onSelect,
    conversationKey,
    multiSelected,
  } = props;
  return (
    <div
      data-slot="conversation-list-item"
      data-selected={selected || multiSelected || undefined}
      className="group relative flex min-w-0 items-center gap-1 rounded-md ring-shadow pe-1 motion-safe:transition-colors hover:bg-secondary data-selected:bg-selection data-selected:hover:bg-selection-hover"
    >
      <button
        type="button"
        data-slot="conversation-list-open"
        data-conversation-key={conversationKey}
        aria-current={selected ? 'page' : undefined}
        aria-pressed={multiSelected || undefined}
        onClick={onSelect}
        className={cn(
          'flex w-full min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 text-start focus-visible:outline-2 focus-visible:outline-ring',
          selected && 'font-medium',
        )}
      >
        {multiSelected && <Check className="size-3.5 shrink-0 text-link" aria-hidden="true" />}
        {leading && (
          <span className="grid size-6 shrink-0 place-items-center text-muted-foreground [&>svg]:size-3.5">
            {leading}
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate text-label">{title}</span>
          {summary && (
            <span className="truncate text-caption font-normal text-muted-foreground">
              {summary}
            </span>
          )}
        </span>
        {trailing && (
          <span className="shrink-0 text-caption text-muted-foreground">{trailing}</span>
        )}
      </button>
      {actions && (
        <div
          data-visible={actionsVisible || undefined}
          className="shrink-0 opacity-0 focus-within:opacity-100 group-hover:opacity-100 data-visible:opacity-100 pointer-coarse:opacity-100"
        >
          {actions}
        </div>
      )}
    </div>
  );
});
