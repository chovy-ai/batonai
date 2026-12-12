import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Archive,
  ArchiveRestore,
  Copy,
  GitFork,
  Minimize2,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from '../../icons';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';
import { toastManager } from '../toast/toast-store';
import { ConversationHeaderDeleteDialog } from './conversation-header-delete-dialog';
import { createVirtualAnchor } from './conversation-header-helpers';
import type {
  ConversationHeaderMenuLabels,
  HeaderMenuAnchorPoint,
} from './conversation-header-types';

export interface ConversationHeaderMenuProps {
  readonly open: boolean;
  readonly anchorPoint: HeaderMenuAnchorPoint | null;
  readonly pinned?: boolean;
  readonly archived?: boolean;
  readonly isRunning?: boolean;
  readonly cwd?: string;
  readonly conversationId?: string;
  readonly labels: ConversationHeaderMenuLabels;
  readonly onOpenChange: (open: boolean) => void;
  readonly onStartRename: () => void;
  readonly onFork: () => void;
  readonly onCompact: () => void;
  readonly onTogglePin?: () => void;
  readonly onToggleArchive?: () => void;
  readonly onDelete?: () => void;
}

function renderCopySubmenu(
  cwd: string | undefined,
  conversationId: string | undefined,
  labels: ConversationHeaderMenuLabels,
  onCopyPath: () => void,
  onCopyId: () => void,
) {
  if (!cwd && !conversationId) {
    return null;
  }
  return (
    <>
      <MenuSeparator />
      <MenuSub>
        <MenuSubTrigger>
          <Copy className="size-3.5" />
          <span>{labels.copy ?? 'Copy'}</span>
        </MenuSubTrigger>
        <MenuSubPopup>
          {cwd ? (
            <MenuItem onClick={onCopyPath}>
              <span>{labels.copyPath ?? 'Copy path'}</span>
            </MenuItem>
          ) : null}
          {conversationId ? (
            <MenuItem onClick={onCopyId}>
              <span>{labels.copyConversationId ?? 'Copy conversation ID'}</span>
            </MenuItem>
          ) : null}
        </MenuSubPopup>
      </MenuSub>
    </>
  );
}

function renderLifecycleItems(
  archived: boolean,
  isRunning: boolean,
  labels: ConversationHeaderMenuLabels,
  onToggleArchive?: () => void,
  onRequestDelete?: () => void,
) {
  if (!onToggleArchive && !onRequestDelete) {
    return null;
  }
  const ArchiveIcon = archived ? ArchiveRestore : Archive;
  const archiveLabel = archived ? (labels.restore ?? 'Restore') : (labels.archive ?? 'Archive');
  return (
    <>
      <MenuSeparator />
      {onToggleArchive ? (
        <MenuItem disabled={isRunning && !archived} onClick={onToggleArchive}>
          <ArchiveIcon className="size-3.5" />
          <span>{archiveLabel}</span>
        </MenuItem>
      ) : null}
      {onRequestDelete ? (
        <MenuItem variant="destructive" onClick={onRequestDelete}>
          <Trash2 className="size-3.5" />
          <span>{labels.delete ?? 'Delete'}</span>
        </MenuItem>
      ) : null}
    </>
  );
}

export const ConversationHeaderMenu = memo(function ConversationHeaderMenu(
  props: ConversationHeaderMenuProps,
) {
  const { open, anchorPoint, pinned = false, archived = false, isRunning = false, labels } = props;
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const virtualAnchor = useMemo(() => createVirtualAnchor(anchorPoint), [anchorPoint]);

  const copyValue = usePersistCallback((value: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      toastManager.add({ type: 'success', title: labels.copied ?? 'Copied to clipboard' });
    });
  });
  const handleCopyPath = usePersistCallback(() => {
    if (props.cwd) {
      copyValue(props.cwd);
    }
  });
  const handleCopyId = usePersistCallback(() => {
    if (props.conversationId) {
      copyValue(props.conversationId);
    }
  });
  const handleRequestDelete = usePersistCallback(() => {
    props.onOpenChange(false);
    setConfirmDeleteOpen(true);
  });
  const handleConfirmDelete = usePersistCallback(() => {
    setConfirmDeleteOpen(false);
    props.onDelete?.();
  });

  const PinIcon = pinned ? PinOff : Pin;
  const pinLabel = pinned ? (labels.unpin ?? 'Unpin') : (labels.pin ?? 'Pin');

  return (
    <>
      <Menu open={open} onOpenChange={props.onOpenChange}>
        <MenuPopup align="start" side="bottom" anchor={virtualAnchor}>
          {props.onTogglePin ? (
            <MenuItem onClick={props.onTogglePin}>
              <PinIcon className="size-3.5" />
              <span>{pinLabel}</span>
            </MenuItem>
          ) : null}
          <MenuItem onClick={props.onStartRename}>
            <Pencil className="size-3.5" />
            <span>{labels.rename}</span>
          </MenuItem>
          <MenuItem onClick={props.onFork}>
            <GitFork className="size-3.5" />
            <span>{labels.fork}</span>
          </MenuItem>
          <MenuItem onClick={props.onCompact}>
            <Minimize2 className="size-3.5" />
            <span>{labels.compact}</span>
          </MenuItem>
          {renderCopySubmenu(props.cwd, props.conversationId, labels, handleCopyPath, handleCopyId)}
          {renderLifecycleItems(
            archived,
            isRunning,
            labels,
            props.onToggleArchive,
            props.onDelete ? handleRequestDelete : undefined,
          )}
        </MenuPopup>
      </Menu>
      <ConversationHeaderDeleteDialog
        open={confirmDeleteOpen}
        labels={labels}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
});
