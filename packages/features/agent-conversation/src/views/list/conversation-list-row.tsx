import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  ContextMenu,
  ConversationListItem,
  type MenuEntry,
  toast,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import {
  compactWorkdir,
  conversationTitle,
  formatCompactRelativeTime,
  projectMonogram,
} from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import { archiveWithFeedback } from './conversation-archive-feedback';
import {
  renderProjectBadge,
  renderProviderMark,
  renderRowStatusBadge,
} from './conversation-list-row-marks';
import { ConversationRowActions } from './conversation-row-actions';

interface ConversationListRowProps {
  readonly conversationId: string;
  readonly projectTitle?: string;
  readonly projectPath?: string;
  readonly projectIconDataUrl?: string;
  readonly isDefaultProject?: boolean;
  readonly selected: boolean;
  readonly muted?: boolean;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab?: (id: string) => void;
}

export const ConversationListRow = observer(function ConversationListRow({
  conversationId,
  projectTitle,
  projectPath,
  projectIconDataUrl,
  isDefaultProject = false,
  selected,
  muted = false,
  onOpen,
  onOpenInTab,
}: ConversationListRowProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const row = service.list.summaries.get(conversationId);
  const title = conversationTitle(row?.title);
  const archived = row?.archived === true;
  const draft = archived ? undefined : service.draftPreview(conversationId);
  const pinned = row?.pinned === true;
  const background =
    (row?.backgroundTasks ?? 0) + (service.delegationSummary(conversationId)?.running ?? 0);
  const unread = Boolean(row?.completion && row.completion.seq > row.readCompletionSeq);
  const [renaming, setRenaming] = useState(false);
  const [remove, setRemove] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const open = usePersistCallback(() => onOpen(conversationId));
  const openInTab = usePersistCallback(() => onOpenInTab?.(conversationId));
  const startRename = usePersistCallback(() => setRenaming(true));
  const cancelRename = usePersistCallback(() => setRenaming(false));

  const commitRename = usePersistCallback(async (nextTitle: string) => {
    if (saving) {
      return;
    }
    setSaving(true);
    const error = await service.rename(conversationId, nextTitle);
    setSaving(false);
    setRenaming(false);
    if (error) {
      toast.error(t('rowRenameFailed'), { description: error.message });
    }
  });

  const feedback = useCopyFeedback(conversationId, {
    copiedLabel: t('copiedConversationId'),
    errorLabel: t('copyConversationIdFailed'),
  });
  const togglePin = usePersistCallback(() => service.pin(conversationId, !pinned));
  const archive = usePersistCallback(() => archiveWithFeedback(service, conversationId, !archived));
  const removeConversation = usePersistCallback(() => {
    service.remove(conversationId);
    setRemove(false);
  });
  const stopBackground = usePersistCallback(async () => {
    const error = await service.stopBackgroundTasks(conversationId);
    if (error) {
      toast.error(t('stopBackgroundFailed'), { description: error.message });
    }
  });

  const items = useMemo<readonly MenuEntry[]>(
    () => [
      ...(onOpenInTab ? [{ id: 'open-tab', label: t('openInNewTab'), onSelect: openInTab }] : []),
      { id: 'pin', label: pinned ? t('unpin') : t('pinConversation'), onSelect: togglePin },
      { id: 'rename', label: t('rename'), onSelect: startRename },
      { id: 'copy', label: t('copyConversationId'), onSelect: feedback.copy },
      {
        id: 'archive',
        label: archived ? t('restoreToActiveList') : t('archive'),
        onSelect: archive,
      },
      ...(background > 0
        ? [{ id: 'stop-background', label: t('stopBackgroundTask'), onSelect: stopBackground }]
        : []),
      {
        id: 'remove',
        label: t('deleteConversation'),
        variant: 'destructive',
        onSelect: () => setRemove(true),
      },
    ],
    [archived, background, onOpenInTab, pinned, feedback.copy, t],
  );

  if (!row) {
    return null;
  }

  const hasPending =
    row.pendingInteractionCount + (service.delegationSummary(conversationId)?.waiting ?? 0) > 0;
  const isRunning = row.status === 'running' || background > 0;
  const monogram = isDefaultProject ? '' : projectMonogram(projectTitle);
  const statusBadge = renderRowStatusBadge({
    isRunning,
    hasPending,
    unread: unread && !archived,
    elapsed: formatCompactRelativeTime(row.lastTurnSentAt || row.updatedAt),
  });

  return (
    <>
      <ContextMenu items={items}>
        <div className="min-w-0">
          <ConversationListItem
            title={title}
            renaming={renaming}
            renameDisabled={saving}
            onCommitRename={commitRename}
            onCancelRename={cancelRename}
            projectBadge={renderProjectBadge({
              monogram,
              isDefault: isDefaultProject,
              iconDataUrl: projectIconDataUrl,
              colorKey: projectPath || row.cwd || projectTitle,
            })}
            projectName={projectTitle?.trim() || t('unassignedProject')}
            timestamp={formatCompactRelativeTime(row.updatedAt || row.createdAt)}
            statusBadge={statusBadge}
            pinned={pinned}
            unread={unread && !archived}
            draft={draft !== undefined}
            summary={draft || row.lastMessagePreview || undefined}
            meta={compactWorkdir(row.cwd) || undefined}
            provider={renderProviderMark(row.provider, isRunning, hasPending)}
            selected={selected}
            muted={muted}
            onSelect={open}
            onOpenInNewTab={onOpenInTab ? openInTab : undefined}
            onDoubleClickTitle={startRename}
            actionsVisible={menuOpen || feedback.status !== 'idle'}
            actions={
              <ConversationRowActions
                title={title}
                pinned={pinned}
                archived={archived}
                menuOpen={menuOpen}
                copyStatus={feedback.status}
                items={items}
                onMenuOpenChange={setMenuOpen}
                onTogglePin={togglePin}
                onArchive={archive}
              />
            }
          />
          <span role="status" className="sr-only">
            {feedback.announcement}
          </span>
        </div>
      </ContextMenu>
      <AlertDialog
        open={remove}
        onOpenChange={setRemove}
        title={t('deleteConversation')}
        description={t('deleteConversationConfirm', { title })}
        confirmLabel={t('delete')}
        variant="destructive"
        onConfirm={removeConversation}
      />
    </>
  );
});
