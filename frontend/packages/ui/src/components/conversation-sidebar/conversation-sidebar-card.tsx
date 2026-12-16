import { type MouseEvent, memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  AntigravityLogo,
  Bot,
  ClaudeLogo,
  Folder,
  HostMachineIcon,
  OpenAIBlossom,
  Pin,
  PinOff,
  SquarePen,
} from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { SidebarProviderKind } from './conversation-hover-card';
import { ConversationProjectIcon } from './conversation-project-icon';
import type { ConversationSidebarCardProps } from './conversation-sidebar-row-types';

function formatCompactCwd(cwd: string): string {
  const trimmed = cwd.trim().replace(/\/+$/, '');
  return trimmed ? (trimmed.split('/').filter(Boolean).at(-1) ?? trimmed) : '';
}

function renderCardProviderLogo(provider: SidebarProviderKind | undefined) {
  if (!provider) {
    return null;
  }
  const logo =
    provider === 'claude' ? (
      <ClaudeLogo size={14} />
    ) : provider === 'codex' ? (
      <OpenAIBlossom size={14} />
    ) : (
      <AntigravityLogo size={14} />
    );
  return (
    <span className="pointer-events-none inline-flex shrink-0 items-center opacity-60" aria-hidden>
      {logo}
    </span>
  );
}

function renderCardPin(
  pinned: boolean,
  unpinLabel: string,
  onQuickUnpin?: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (!pinned) {
    return null;
  }
  if (!onQuickUnpin) {
    return <Pin className="size-3 shrink-0 text-muted-foreground/65" aria-hidden />;
  }
  return (
    <SharedTooltipTrigger label={unpinLabel} side="top">
      <button
        type="button"
        aria-label={unpinLabel}
        onClick={onQuickUnpin}
        className="group/unpin relative z-20 inline-flex shrink-0 cursor-pointer items-center rounded-sm text-muted-foreground/65 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Pin className="size-3 shrink-0 group-hover/unpin:hidden group-focus-visible/unpin:hidden" />
        <PinOff className="hidden size-3 shrink-0 group-hover/unpin:block group-focus-visible/unpin:block" />
      </button>
    </SharedTooltipTrigger>
  );
}

function renderCardBottomLine(props: ConversationSidebarCardProps) {
  const envLabel = props.environmentLabel?.trim();
  const locationText = envLabel || (props.cwd ? formatCompactCwd(props.cwd) : undefined);
  const hasTasks = Boolean(props.backgroundTasks && props.backgroundTasks > 0);
  if (!locationText && !hasTasks && !props.provider) {
    return null;
  }
  return (
    <div className="mt-0.5 flex min-h-4 min-w-0 items-center gap-1.5 overflow-x-clip text-xs text-secondary-label">
      {locationText ? (
        <span className="flex min-w-0 items-center gap-1.5">
          {envLabel ? (
            <HostMachineIcon label={envLabel} className="size-3.5 shrink-0 text-icon-muted" />
          ) : (
            <Folder className="size-3.5 shrink-0 text-icon-muted" aria-hidden />
          )}
          <span className="min-w-0 truncate">{locationText}</span>
        </span>
      ) : null}
      <span className="min-w-0 flex-1" />
      {hasTasks ? (
        <span
          className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-secondary-label"
          aria-hidden
        >
          <Bot className="size-3.5 shrink-0 text-icon-muted" />
          {props.backgroundTasks}
        </span>
      ) : null}
      {renderCardProviderLogo(props.provider)}
    </div>
  );
}

export const ConversationSidebarCard = memo(function ConversationSidebarCard(
  props: ConversationSidebarCardProps,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stopInputPropagation = usePersistCallback((event: MouseEvent<HTMLInputElement>) => {
    event.stopPropagation();
  });

  useEffect(() => {
    if (props.editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [props.editing]);

  const shouldRecede = props.status === 'ready' && !props.active && !props.hasUnsentDraft;

  return (
    <div className="flex w-full min-w-0 flex-col px-(--baton-sidebar-row-content-inset) py-(--baton-sidebar-content-inset)">
      <div className="flex h-5 min-w-0 items-center gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-clip">
          {props.hasUnsentDraft ? (
            <SquarePen className="size-3 shrink-0 text-warning-foreground" aria-hidden />
          ) : null}
          {props.projectTitle || props.projectIconDataUrl ? (
            <ConversationProjectIcon
              title={props.projectTitle}
              iconDataUrl={props.projectIconDataUrl}
              className="size-4 shrink-0"
            />
          ) : null}
          {renderCardPin(props.pinned, props.unpinLabel, props.onQuickUnpin)}
          {props.projectTitle ? (
            <span className="min-w-0 truncate text-xs font-normal text-secondary-label">
              {props.projectTitle}
            </span>
          ) : null}
        </div>
        {!props.editing ? (
          <div className="pointer-events-none relative z-20 flex shrink-0 items-center">
            {props.trailing}
          </div>
        ) : null}
      </div>

      <div className="mt-1 flex h-5 min-w-0 items-center gap-1.5">
        {props.editing ? (
          <input
            ref={inputRef}
            value={props.editingValue}
            dir="auto"
            aria-label={props.renameAriaLabel}
            onChange={props.onRenameInput}
            onFocus={props.onRenameFocus}
            onKeyDown={props.onRenameKeyDown}
            onBlur={props.onRenameBlur}
            onClick={stopInputPropagation}
            onDoubleClick={stopInputPropagation}
            className="relative z-20 h-5 w-full min-w-0 flex-1 rounded-sm bg-card px-1 text-sm font-medium text-card-foreground outline-none ring-1 ring-inset ring-input focus:ring-foreground"
          />
        ) : (
          <button
            type="button"
            aria-current={props.active ? 'page' : undefined}
            onClick={props.onSelect}
            onDoubleClick={props.onDoubleClick}
            onContextMenu={props.onContextMenu}
            onKeyDown={props.onKeyDown}
            className="flex min-w-0 flex-1 cursor-pointer items-center text-left outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            <span
              dir="auto"
              className={cn(
                'min-w-0 flex-1 truncate text-start text-sm transition-opacity',
                shouldRecede
                  ? 'font-normal text-foreground/75 group-hover/sidebar-row:text-foreground group-focus-within/sidebar-row:text-foreground'
                  : 'font-medium text-foreground',
              )}
            >
              {props.displayTitle}
            </span>
          </button>
        )}
      </div>

      {renderCardBottomLine(props)}
    </div>
  );
});
