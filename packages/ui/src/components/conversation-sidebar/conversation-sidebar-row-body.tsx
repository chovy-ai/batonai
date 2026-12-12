import { type ChangeEvent, type KeyboardEvent, type MouseEvent, memo } from 'react';
import {
  AntigravityLogo,
  CircleCheck,
  CircleDashed,
  ClaudeLogo,
  OpenAIBlossom,
  ShieldQuestion,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Input } from '../input/input';
import type { SidebarProviderKind } from './conversation-hover-card';
import type { ConversationRowStatus } from './conversation-sidebar-row-types';

export interface ConversationSidebarRowBodyProps {
  readonly displayTitle: string;
  readonly preview?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly status: ConversationRowStatus;
  readonly active: boolean;
  readonly editing: boolean;
  readonly editingValue: string;
  readonly onSelect: () => void;
  readonly onDoubleClick: () => void;
  readonly onContextMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRenameInput: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onRenameKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onRenameBlur: () => void;
}

function renderStatusIcon(status: ConversationRowStatus) {
  if (status === 'ready') {
    return null;
  }
  const icon =
    status === 'running' ? (
      <CircleDashed className="size-3.5 animate-spin text-info-foreground" />
    ) : status === 'waiting' ? (
      <ShieldQuestion className="size-3.5 text-warning-foreground" />
    ) : (
      <CircleCheck className="size-3.5 text-success-foreground" />
    );
  return (
    <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden>
      {icon}
    </span>
  );
}

function renderProviderIcon(provider: SidebarProviderKind | undefined) {
  if (!provider) {
    return null;
  }
  const logo =
    provider === 'claude' ? (
      <ClaudeLogo size={12} />
    ) : provider === 'codex' ? (
      <OpenAIBlossom size={12} />
    ) : (
      <AntigravityLogo size={12} />
    );
  return (
    <span className="shrink-0 opacity-75" aria-hidden>
      {logo}
    </span>
  );
}

export const ConversationSidebarRowBody = memo(function ConversationSidebarRowBody({
  displayTitle,
  preview,
  provider,
  backgroundTasks,
  status,
  active,
  editing,
  editingValue,
  onSelect,
  onDoubleClick,
  onContextMenu,
  onRenameInput,
  onRenameKeyDown,
  onRenameBlur,
}: ConversationSidebarRowBodyProps) {
  const emphasized = active || status !== 'ready';

  return (
    <>
      {renderStatusIcon(status)}
      {editing ? (
        <Input
          autoFocus
          size="sm"
          value={editingValue}
          onChange={onRenameInput}
          onKeyDown={onRenameKeyDown}
          onBlur={onRenameBlur}
          className="h-6 min-w-0 flex-1"
        />
      ) : (
        <button
          type="button"
          onClick={onSelect}
          onDoubleClick={onDoubleClick}
          onContextMenu={onContextMenu}
          className="flex min-w-0 flex-1 cursor-pointer flex-col text-left outline-none"
        >
          <span className="flex items-center gap-1.5">
            {renderProviderIcon(provider)}
            <span
              className={cn(
                'truncate text-[13px] leading-snug',
                emphasized ? 'font-medium' : 'font-normal group-hover:font-medium',
              )}
            >
              {displayTitle}
            </span>
            {backgroundTasks && backgroundTasks > 0 ? (
              <span className="shrink-0 rounded-full bg-info/15 px-1.5 text-2xs font-medium tabular-nums text-info-foreground">
                {backgroundTasks}
              </span>
            ) : null}
          </span>
          {preview ? (
            <span className="truncate text-xs text-sidebar-muted-foreground">{preview}</span>
          ) : null}
        </button>
      )}
    </>
  );
});
