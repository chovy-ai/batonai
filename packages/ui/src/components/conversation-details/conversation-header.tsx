import { type ChangeEvent, type KeyboardEvent, memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ChevronDown,
  Folder,
  GitFork,
  PanelRight,
  Pencil,
  Sparkles,
  SquareMenu,
} from '../../icons';
import { Input } from '../input/input';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import { Toggle } from '../toggle/toggle';

export interface ConversationHeaderLabels {
  readonly untitled: string;
  readonly actions: string;
  readonly rename: string;
  readonly fork: string;
  readonly compact: string;
  readonly toggleDetails: string;
  readonly toggleRightPanel: string;
}

export interface ConversationHeaderProps {
  readonly projectTitle?: string;
  readonly title: string;
  readonly showTitle?: boolean;
  readonly canMutate: boolean;
  readonly detailsOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly leadingSlot?: ReactNode;
  readonly navigatorSlot?: ReactNode;
  readonly labels: ConversationHeaderLabels;
  readonly onNewInProject?: () => void;
  readonly onRename: (title: string) => void;
  readonly onFork: () => void;
  readonly onCompact: () => void;
  readonly onToggleDetails: () => void;
  readonly onToggleRightPanel: () => void;
}

export const ConversationHeader = memo(function ConversationHeader({
  projectTitle,
  title,
  showTitle = true,
  canMutate,
  detailsOpen,
  rightPanelOpen,
  leadingSlot,
  navigatorSlot,
  labels,
  onNewInProject,
  onRename,
  onFork,
  onCompact,
  onToggleDetails,
  onToggleRightPanel,
}: ConversationHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);

  const handleStartEdit = usePersistCallback(() => {
    setDraftTitle(title);
    setEditing(true);
  });

  const handleInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraftTitle(event.target.value);
  });

  const handleCommit = usePersistCallback(() => {
    setEditing(false);
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== title) {
      onRename(trimmed);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleCommit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(false);
    }
  });

  const displayTitle = title.trim() || labels.untitled;

  return (
    <header
      data-slot="conversation-header"
      className="baton-drag-region flex h-(--baton-workspace-topbar-height) shrink-0 items-center justify-between gap-2 bg-background px-3 group-data-[state=collapsed]/sidebar-wrapper:pl-[var(--baton-workspace-titlebar-content-left)]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {leadingSlot}
        {showTitle ? (
          <nav aria-label={labels.actions} className="flex min-w-0 flex-1 items-center gap-1.5">
            {projectTitle ? (
              <>
                <button
                  type="button"
                  disabled={!onNewInProject}
                  onClick={onNewInProject}
                  className="inline-flex max-w-44 shrink items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:hover:text-muted-foreground"
                >
                  <Folder className="size-3.5 shrink-0 opacity-80" aria-hidden />
                  <span className="truncate">{projectTitle}</span>
                </button>
                <span className="text-sm text-muted-foreground/50">/</span>
              </>
            ) : null}
            {editing ? (
              <Input
                autoFocus
                size="sm"
                value={draftTitle}
                onChange={handleInputChange}
                onBlur={handleCommit}
                onKeyDown={handleKeyDown}
                className="h-7 max-w-xs"
              />
            ) : canMutate ? (
              <Menu>
                <MenuTrigger
                  render={
                    <button
                      type="button"
                      aria-label={labels.actions}
                      onDoubleClick={handleStartEdit}
                      className="group/title inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-sm text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="truncate">{displayTitle}</span>
                      <ChevronDown
                        aria-hidden
                        className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/title:opacity-100 group-focus-visible/title:opacity-100"
                      />
                    </button>
                  }
                />
                <MenuPopup align="start">
                  <MenuItem onClick={handleStartEdit}>
                    <Pencil className="size-3.5" />
                    <span>{labels.rename}</span>
                  </MenuItem>
                  <MenuItem onClick={onFork}>
                    <GitFork className="size-3.5" />
                    <span>{labels.fork}</span>
                  </MenuItem>
                  <MenuItem onClick={onCompact}>
                    <Sparkles className="size-3.5" />
                    <span>{labels.compact}</span>
                  </MenuItem>
                </MenuPopup>
              </Menu>
            ) : (
              <span className="truncate text-sm font-medium text-foreground">{displayTitle}</span>
            )}
          </nav>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {navigatorSlot}
        {canMutate ? (
          <Toggle
            variant="ghost"
            size="sm"
            pressed={detailsOpen}
            aria-label={labels.toggleDetails}
            onPressedChange={onToggleDetails}
          >
            <SquareMenu className="size-4" />
          </Toggle>
        ) : null}
        <Toggle
          variant="ghost"
          size="sm"
          pressed={rightPanelOpen}
          aria-label={labels.toggleRightPanel}
          onPressedChange={onToggleRightPanel}
        >
          <PanelRight className="size-4" />
        </Toggle>
      </div>
    </header>
  );
});
