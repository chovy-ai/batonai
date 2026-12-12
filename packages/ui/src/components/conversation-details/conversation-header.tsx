import { type ChangeEvent, type KeyboardEvent, memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitFork, MoreHorizontal, PanelRight, Pencil, Sparkles, SquareMenu } from '../../icons';
import { Button } from '../button/button';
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

  return (
    <header
      data-slot="conversation-header"
      className="baton-drag-region flex h-(--baton-workspace-topbar-height) shrink-0 items-center justify-between gap-2 bg-background px-3"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {leadingSlot}
        {showTitle ? (
          <>
            {projectTitle ? (
              <>
                <span className="shrink-0 text-xs text-muted-foreground">{projectTitle}</span>
                <span className="text-xs text-muted-foreground/50">/</span>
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
            ) : (
              <button
                type="button"
                disabled={!canMutate}
                onClick={canMutate ? handleStartEdit : undefined}
                className="truncate text-left text-sm font-medium text-foreground transition-colors hover:text-primary disabled:hover:text-foreground"
              >
                {title.trim() || labels.untitled}
              </button>
            )}
          </>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {navigatorSlot}
        {canMutate ? (
          <Menu>
            <MenuTrigger
              render={
                <Button variant="ghost" size="icon-sm" aria-label={labels.actions}>
                  <MoreHorizontal className="size-4" />
                </Button>
              }
            />
            <MenuPopup align="end">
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
        ) : null}
        <Toggle
          variant="ghost"
          size="sm"
          pressed={detailsOpen}
          aria-label={labels.toggleDetails}
          onPressedChange={onToggleDetails}
        >
          <SquareMenu className="size-4" />
        </Toggle>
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
