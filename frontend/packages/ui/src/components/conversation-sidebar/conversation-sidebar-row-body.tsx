import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useEffect,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { AntigravityLogo, Bot, ClaudeLogo, OpenAIBlossom, SquarePen } from '../../icons';
import { cn } from '../../lib/cn';
import type { SidebarProviderKind } from './conversation-hover-card';
import { ConversationProjectIcon } from './conversation-project-icon';
import type { ConversationRowStatus } from './conversation-sidebar-row-types';

export interface ConversationSidebarRowBodyProps {
  readonly displayTitle: string;
  readonly preview?: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly status: ConversationRowStatus;
  readonly active: boolean;
  readonly archived: boolean;
  readonly inFolder: boolean;
  readonly hasUnsentDraft: boolean;
  readonly editing: boolean;
  readonly editingValue: string;
  readonly renameAriaLabel: string;
  readonly onSelect: () => void;
  readonly onDoubleClick: () => void;
  readonly onContextMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  readonly onRenameInput: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onRenameFocus: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onRenameKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onRenameBlur: () => void;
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
    <span className="inline-flex shrink-0 items-center opacity-60" aria-hidden>
      {logo}
    </span>
  );
}

function resolveTitleClass(active: boolean, archived: boolean, shouldRecede: boolean): string {
  const toneClass =
    archived && !active
      ? 'text-secondary-label group-hover/sidebar-row:text-sidebar-foreground group-focus-within/sidebar-row:text-sidebar-foreground'
      : shouldRecede
        ? 'text-sidebar-foreground/75 group-hover/sidebar-row:text-sidebar-foreground group-focus-within/sidebar-row:text-sidebar-foreground'
        : 'text-sidebar-foreground';
  return cn(
    'min-w-0 flex-1 truncate text-sm leading-snug',
    shouldRecede ? 'font-normal' : 'font-medium',
    toneClass,
  );
}

function renderProjectIcon(
  inFolder: boolean,
  active: boolean,
  archived: boolean,
  projectTitle?: string,
  projectIconDataUrl?: string,
) {
  if (inFolder || (!projectTitle && !projectIconDataUrl)) {
    return null;
  }
  return (
    <span
      className={cn(
        'flex shrink-0 items-center transition-opacity group-data-[folder-rows=true]/folder-list:hidden',
        (!active || archived) &&
          'opacity-40 grayscale group-hover/sidebar-row:opacity-100 group-hover/sidebar-row:grayscale-0 group-focus-within/sidebar-row:opacity-100 group-focus-within/sidebar-row:grayscale-0',
      )}
    >
      <ConversationProjectIcon
        title={projectTitle}
        iconDataUrl={projectIconDataUrl}
        className="size-4 shrink-0"
      />
    </span>
  );
}

export const ConversationSidebarRowBody = memo(function ConversationSidebarRowBody({
  displayTitle,
  preview,
  projectTitle,
  projectIconDataUrl,
  provider,
  backgroundTasks,
  status,
  active,
  archived,
  inFolder,
  hasUnsentDraft,
  editing,
  editingValue,
  renameAriaLabel,
  onSelect,
  onDoubleClick,
  onContextMenu,
  onKeyDown,
  onRenameInput,
  onRenameFocus,
  onRenameKeyDown,
  onRenameBlur,
}: ConversationSidebarRowBodyProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stopInputPropagation = usePersistCallback((event: MouseEvent<HTMLInputElement>) => {
    event.stopPropagation();
  });

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const shouldRecede = status === 'ready' && !active && !hasUnsentDraft;

  return (
    <>
      {renderProjectIcon(inFolder, active, archived, projectTitle, projectIconDataUrl)}
      {hasUnsentDraft ? (
        <SquarePen className="size-3 shrink-0 text-warning-foreground" aria-hidden />
      ) : null}
      {editing ? (
        <input
          ref={inputRef}
          value={editingValue}
          dir="auto"
          aria-label={renameAriaLabel}
          onChange={onRenameInput}
          onFocus={onRenameFocus}
          onKeyDown={onRenameKeyDown}
          onBlur={onRenameBlur}
          onClick={stopInputPropagation}
          onDoubleClick={stopInputPropagation}
          className="h-6 min-w-0 flex-1 rounded-sm bg-card px-1.5 text-sm font-medium text-card-foreground outline-none ring-1 ring-inset ring-input focus:ring-foreground"
        />
      ) : (
        <button
          type="button"
          aria-current={active ? 'page' : undefined}
          onClick={onSelect}
          onDoubleClick={onDoubleClick}
          onContextMenu={onContextMenu}
          onKeyDown={onKeyDown}
          className="flex min-w-0 flex-1 cursor-pointer flex-col text-left outline-none"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {renderProviderIcon(provider)}
            <span className={resolveTitleClass(active, archived, shouldRecede)}>
              {displayTitle}
            </span>
            {backgroundTasks && backgroundTasks > 0 ? (
              <span
                className="inline-flex shrink-0 items-center gap-0.5 text-xs tabular-nums text-secondary-label"
                aria-hidden
              >
                <Bot className="size-3 text-icon-muted" />
                {backgroundTasks}
              </span>
            ) : null}
          </span>
          {preview ? (
            <span className="truncate text-xs text-secondary-label">{preview}</span>
          ) : null}
        </button>
      )}
    </>
  );
});
