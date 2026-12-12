import { type MouseEvent, memo } from 'react';
import { Check, Pin, PinOff, Undo2 } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ConversationRowStatus } from './conversation-sidebar-row-types';

export interface ConversationSidebarRowTrailingProps {
  readonly status: ConversationRowStatus;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly isDraft: boolean;
  readonly menuOpen: boolean;
  readonly timestamp?: string;
  readonly runningDuration?: string;
  readonly jumpIndex?: number;
  readonly showJumpHints: boolean;
  readonly unpinLabel: string;
  readonly archiveLabel: string;
  readonly restoreLabel: string;
  readonly onQuickUnpin?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onQuickArchive?: (event: MouseEvent<HTMLButtonElement>) => void;
}

function renderTrailingMeta(
  status: ConversationRowStatus,
  showJumpHints: boolean,
  jumpIndex: number | undefined,
  runningDuration: string | undefined,
  timestamp: string | undefined,
) {
  if (showJumpHints && jumpIndex) {
    return <Kbd className="shrink-0">{jumpIndex}</Kbd>;
  }
  if (status === 'running' && runningDuration) {
    return (
      <span
        data-slot="running-duration"
        className="shrink-0 text-2xs font-medium tabular-nums text-info-foreground group-hover:hidden"
      >
        {runningDuration}
      </span>
    );
  }
  if (timestamp) {
    return (
      <span className="shrink-0 text-2xs tabular-nums text-sidebar-muted-foreground group-hover:hidden">
        {timestamp}
      </span>
    );
  }
  return null;
}

export const ConversationSidebarRowTrailing = memo(function ConversationSidebarRowTrailing({
  status,
  pinned,
  archived,
  isDraft,
  menuOpen,
  timestamp,
  runningDuration,
  jumpIndex,
  showJumpHints,
  unpinLabel,
  archiveLabel,
  restoreLabel,
  onQuickUnpin,
  onQuickArchive,
}: ConversationSidebarRowTrailingProps) {
  const quickActionLabel = archived ? restoreLabel : archiveLabel;

  return (
    <>
      {pinned && onQuickUnpin ? (
        <Button
          variant="ghost-muted"
          size="icon-micro"
          aria-label={unpinLabel}
          onClick={onQuickUnpin}
          className="group/pin shrink-0 text-sidebar-muted-foreground"
        >
          <Pin className="size-3 group-hover/pin:hidden" />
          <PinOff className="hidden size-3 group-hover/pin:block" />
        </Button>
      ) : null}

      {menuOpen
        ? null
        : renderTrailingMeta(status, showJumpHints, jumpIndex, runningDuration, timestamp)}

      {!isDraft && onQuickArchive ? (
        <span
          className={cn('shrink-0 items-center', menuOpen ? 'flex' : 'hidden group-hover:flex')}
        >
          <SharedTooltipTrigger label={quickActionLabel} side="top">
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={quickActionLabel}
              onClick={onQuickArchive}
            >
              {archived ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
            </Button>
          </SharedTooltipTrigger>
        </span>
      ) : null}
    </>
  );
});
