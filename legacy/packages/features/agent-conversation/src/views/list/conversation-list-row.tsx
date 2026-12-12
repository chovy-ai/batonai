import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  ContextMenu,
  ConversationListItem,
  formatConversationDraftPreview,
  toast,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import {
  compactWorkdir,
  conversationTitle,
  formatCompactRelativeTime,
  projectMonogram,
} from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import {
  renderProjectBadge,
  renderProviderMark,
  renderRowStatusBadge,
} from './conversation-list-row-marks';
import { ConversationRowActions } from './conversation-row-actions';
import { useConversationListRowMenu } from './use-conversation-list-row-menu';

interface ConversationListRowProps {
  readonly conversationId: string;
  readonly projectTitle?: string;
  readonly projectPath?: string;
  readonly projectIconDataUrl?: string;
  readonly isDefaultProject?: boolean;
  readonly selected: boolean;
  readonly multiSelected: boolean;
  readonly onChangeSelectedArchive: (archived: boolean) => void;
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
  multiSelected,
  onChangeSelectedArchive,
  muted = false,
  onOpen,
  onOpenInTab,
}: ConversationListRowProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const row = service.list.summaries.get(conversationId);
  const title = conversationTitle(row?.title);
  const archived = row?.archived === true;
  const draft = archived
    ? undefined
    : formatConversationDraftPreview(service.draftPreview(conversationId));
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
  const askRemove = usePersistCallback(() => setRemove(true));
  const removeConversation = usePersistCallback(() => {
    service.remove(conversationId);
    setRemove(false);
  });
  const { items, selectionItems, archive, togglePin } = useConversationListRowMenu({
    conversationId,
    pinned,
    archived,
    background,
    copy: feedback.copy,
    startRename,
    askRemove,
    openInTab: onOpenInTab ? openInTab : undefined,
    onChangeSelectedArchive,
  });

  const menuItems = multiSelected ? selectionItems : items;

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
      <ContextMenu items={menuItems} restoreFocusSelector='[data-slot="conversation-list-open"]'>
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
            conversationKey={conversationId}
            multiSelected={multiSelected}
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
                items={menuItems}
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
