import { type MouseEvent, memo } from 'react';
import { ArrowRight } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { DetailsRelatedConversation } from './conversation-details-types';
import { DetailsRelationshipIcon } from './details-relationship-icon';
import { ThreadDetailsControl } from './thread-details-control';
import { THREAD_DETAILS_PANEL_LABEL_CLASS } from './thread-details-styles';

export interface DetailsRelatedRowProps {
  readonly item: DetailsRelatedConversation;
  readonly hint: string;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const DetailsRelatedRow = memo(function DetailsRelatedRow({
  item,
  hint,
  onClick,
}: DetailsRelatedRowProps) {
  return (
    <SharedTooltipTrigger label={`${item.title} · ${hint}`} side="left">
      <ThreadDetailsControl
        className="group"
        data-conversation-id={item.id}
        data-relation={item.relation}
        data-title={item.title}
        onClick={onClick}
      >
        <DetailsRelationshipIcon kind={item.relation} />
        <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, 'min-w-0 flex-1 truncate')}>
          {item.title}
        </span>
        <ArrowRight
          aria-hidden
          className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
        />
      </ThreadDetailsControl>
    </SharedTooltipTrigger>
  );
});
