import { type ComponentType, type MouseEvent, memo } from 'react';
import {
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  MessageCircleQuestion,
  Pin,
  PinOff,
  ShieldQuestion,
  Undo2,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  type ConversationRowStatus,
  type ConversationSidebarRowTrailingProps,
  JUMP_HINT_SLOT_CLASS_NAME,
} from './conversation-sidebar-row-types';

export type { ConversationSidebarRowTrailingProps };

type StatusMeta = {
  readonly icon: ComponentType<{ readonly className?: string }>;
  readonly toneClass: string;
  readonly spin?: boolean;
};

const STATUS_META: Partial<Record<ConversationRowStatus, StatusMeta>> = {
  running: { icon: CircleDashed, toneClass: 'text-info-foreground', spin: true },
  waiting: { icon: ShieldQuestion, toneClass: 'text-warning-foreground' },
  input: { icon: MessageCircleQuestion, toneClass: 'text-info-foreground' },
  error: { icon: CircleAlert, toneClass: 'text-error-foreground' },
  unread: { icon: CircleCheck, toneClass: 'text-success-foreground' },
};

function renderStatusBadge(
  status: ConversationRowStatus,
  statusLabel?: string,
  runningDuration?: string,
) {
  const meta = STATUS_META[status];
  if (!meta) {
    return null;
  }
  const Icon = meta.icon;
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', meta.toneClass)}>
      <Icon className={cn('size-3 shrink-0', meta.spin && 'animate-spin')} aria-hidden />
      {status === 'running' && runningDuration ? (
        <span data-slot="running-duration" className="tabular-nums">
          {runningDuration}
        </span>
      ) : statusLabel ? (
        <span>{statusLabel}</span>
      ) : null}
    </span>
  );
}

function renderQuickArchiveControl(
  archived: boolean,
  status: ConversationRowStatus,
  menuOpen: boolean,
  label: string,
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (!onClick) {
    return null;
  }
  return (
    <span
      className={cn(
        'pointer-events-none absolute inset-y-0 right-0 flex items-center opacity-0 transition-opacity group-hover/sidebar-row:pointer-events-auto group-hover/sidebar-row:static group-hover/sidebar-row:opacity-100 focus-within:pointer-events-auto focus-within:static focus-within:opacity-100',
        menuOpen && 'pointer-events-auto static opacity-100',
      )}
    >
      <SharedTooltipTrigger label={label} side="right">
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={label}
          disabled={!archived && status === 'running'}
          onClick={onClick}
        >
          {archived ? (
            <Undo2 className="size-3.5" aria-hidden />
          ) : (
            <Check className="size-3" aria-hidden />
          )}
        </Button>
      </SharedTooltipTrigger>
    </span>
  );
}

function renderPinButton(
  pinned: boolean,
  unpinLabel: string,
  onQuickUnpin?: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (!pinned || !onQuickUnpin) {
    return null;
  }
  return (
    <SharedTooltipTrigger label={unpinLabel} side="top">
      <button
        type="button"
        aria-label={unpinLabel}
        onClick={onQuickUnpin}
        className="group/pin inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-sidebar-muted-foreground/75 outline-none transition-colors hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Pin className="size-3 group-hover/pin:hidden group-focus-visible/pin:hidden" aria-hidden />
        <PinOff
          className="hidden size-3 group-hover/pin:block group-focus-visible/pin:block"
          aria-hidden
        />
      </button>
    </SharedTooltipTrigger>
  );
}

export const ConversationSidebarRowTrailing = memo(function ConversationSidebarRowTrailing({
  status,
  statusLabel,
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
  const showQuickArchive = !isDraft && Boolean(onQuickArchive);
  const showJump = Boolean(showJumpHints && jumpIndex && !menuOpen);
  const statusBadge = renderStatusBadge(status, statusLabel, runningDuration);
  const hasIdleMeta = Boolean(statusBadge || timestamp);

  return (
    <>
      {renderPinButton(pinned, unpinLabel, onQuickUnpin)}
      {hasIdleMeta || showQuickArchive || showJump ? (
        <span
          className={cn(
            'relative ml-auto flex h-6 shrink-0 items-center justify-end',
            showJump && JUMP_HINT_SLOT_CLASS_NAME,
          )}
        >
          {hasIdleMeta ? (
            <span
              className={cn(
                'inline-flex items-center justify-end transition-opacity',
                (showQuickArchive || menuOpen) &&
                  'group-hover/sidebar-row:pointer-events-none group-hover/sidebar-row:absolute group-hover/sidebar-row:right-0 group-hover/sidebar-row:opacity-0 group-focus-within/sidebar-row:pointer-events-none group-focus-within/sidebar-row:absolute group-focus-within/sidebar-row:right-0 group-focus-within/sidebar-row:opacity-0',
                menuOpen && 'pointer-events-none absolute right-0 opacity-0',
              )}
            >
              {statusBadge ?? (
                <span className="text-xs tabular-nums text-secondary-label">{timestamp}</span>
              )}
            </span>
          ) : null}

          {isDraft
            ? null
            : renderQuickArchiveControl(
                archived,
                status,
                menuOpen,
                quickActionLabel,
                onQuickArchive,
              )}

          {showJump ? (
            <Kbd aria-hidden data-jump-hint>
              {jumpIndex}
            </Kbd>
          ) : null}
        </span>
      ) : null}
    </>
  );
});
