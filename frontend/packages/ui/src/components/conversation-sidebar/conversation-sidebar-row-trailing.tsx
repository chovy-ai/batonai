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
  resolveSidebarIdleMetaClass,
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
  input: { icon: MessageCircleQuestion, toneClass: 'text-status-input' },
  error: { icon: CircleAlert, toneClass: 'text-error-foreground' },
  unread: { icon: CircleCheck, toneClass: 'text-success-foreground' },
};

function renderStatusBadge(
  status: ConversationRowStatus,
  isCard: boolean,
  statusLabel?: string,
  runningDuration?: string,
) {
  const meta = STATUS_META[status];
  if (!meta) {
    return null;
  }
  const Icon = meta.icon;
  const iconSizeClass = isCard ? 'size-4' : 'size-3';
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', meta.toneClass)}>
      <Icon className={cn(iconSizeClass, 'shrink-0', meta.spin && 'animate-spin')} aria-hidden />
      {statusLabel ? <span>{statusLabel}</span> : null}
      {status === 'running' && runningDuration ? (
        <span data-slot="running-duration" className="tabular-nums">
          {runningDuration}
        </span>
      ) : null}
    </span>
  );
}

function renderQuickArchiveControl(
  archived: boolean,
  status: ConversationRowStatus,
  isCard: boolean,
  menuOpen: boolean,
  label: string,
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (!onClick) {
    return null;
  }
  const wrapperClass = cn(
    'pointer-events-none absolute inset-y-0 right-0 flex opacity-0 transition-opacity group-hover/sidebar-row:pointer-events-auto group-hover/sidebar-row:static group-hover/sidebar-row:opacity-100 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:static has-[:focus-visible]:opacity-100',
    isCard ? 'items-stretch' : 'items-center',
    menuOpen && 'pointer-events-auto static opacity-100',
  );
  const icon = archived ? (
    <Undo2 className="size-3.5 shrink-0" aria-hidden />
  ) : (
    <Check className={cn(isCard ? 'size-3.5' : 'size-3', 'shrink-0')} aria-hidden />
  );
  return (
    <span className={wrapperClass}>
      <SharedTooltipTrigger label={label} side="right">
        {isCard ? (
          <button
            type="button"
            aria-label={label}
            disabled={!archived && status === 'running'}
            onClick={onClick}
            className="-mr-1 inline-flex cursor-pointer items-center gap-1 rounded-md bg-transparent px-1.5 text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
          >
            {icon}
            <span>{label}</span>
          </button>
        ) : (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={label}
            disabled={!archived && status === 'running'}
            onClick={onClick}
          >
            {icon}
          </Button>
        )}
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
        className="group/pin inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground/65 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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

export const ConversationSidebarRowTrailing = memo(function ConversationSidebarRowTrailing(
  props: ConversationSidebarRowTrailingProps,
) {
  const isCard = (props.variant ?? 'slim') === 'card';
  const quickActionLabel = props.archived ? props.restoreLabel : props.archiveLabel;
  const showQuickArchive = !props.isDraft && Boolean(props.onQuickArchive);
  const showJump = Boolean(props.showJumpHints && props.jumpIndex && !props.menuOpen);
  const statusBadge = renderStatusBadge(
    props.status,
    isCard,
    props.statusLabel,
    props.runningDuration,
  );
  const hasIdleMeta = Boolean(statusBadge || props.timestamp);
  const showSlot = hasIdleMeta || showQuickArchive || showJump;

  return (
    <>
      {isCard ? null : renderPinButton(props.pinned, props.unpinLabel, props.onQuickUnpin)}
      {showSlot ? (
        <span
          className={cn(
            'group/sidebar-status-slot relative ml-auto flex shrink-0 items-center justify-end',
            isCard ? 'h-5 min-w-8 items-stretch text-xs' : 'h-6',
            showJump && JUMP_HINT_SLOT_CLASS_NAME,
          )}
        >
          {hasIdleMeta ? (
            <span className={resolveSidebarIdleMetaClass(showQuickArchive, props.menuOpen)}>
              {statusBadge ?? (
                <span className="text-xs tabular-nums text-secondary-label">{props.timestamp}</span>
              )}
            </span>
          ) : null}

          {props.isDraft
            ? null
            : renderQuickArchiveControl(
                props.archived,
                props.status,
                isCard,
                props.menuOpen,
                quickActionLabel,
                props.onQuickArchive,
              )}

          {showJump ? (
            <Kbd aria-hidden data-jump-hint>
              {props.jumpIndex}
            </Kbd>
          ) : null}
        </span>
      ) : null}
    </>
  );
});
