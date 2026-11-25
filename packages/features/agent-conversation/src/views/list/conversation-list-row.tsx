import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback } from '@batonai/ui';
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
  const service = useService(IAgentConversationService);
  const row = service.list.summaries.get(conversationId);
  const title = conversationTitle(row?.title);
  const archived = row?.archived === true;
  const pinned = row?.pinned === true;
  const background = (row?.backgroundTasks ?? 0) + (row?.runningDelegations ?? 0);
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
      toast.error('重命名失败', { description: error.message });
    }
  });

  const feedback = useCopyFeedback(conversationId, {
    copiedLabel: '已复制会话 ID',
    errorLabel: '复制会话 ID 失败，请重试',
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
      toast.error('无法停止后台任务', { description: error.message });
    }
  });

  const items = useMemo<readonly MenuEntry[]>(
    () => [
      ...(onOpenInTab ? [{ id: 'open-tab', label: '在新标签页打开', onSelect: openInTab }] : []),
      { id: 'pin', label: pinned ? '取消置顶' : '置顶对话', onSelect: togglePin },
      { id: 'rename', label: '重命名', onSelect: startRename },
      { id: 'copy', label: '复制会话 ID', onSelect: feedback.copy },
      { id: 'archive', label: archived ? '恢复到活跃列表' : '归档', onSelect: archive },
      ...(background > 0
        ? [{ id: 'stop-background', label: '停止后台任务', onSelect: stopBackground }]
        : []),
      { id: 'remove', label: '删除对话', variant: 'destructive', onSelect: () => setRemove(true) },
    ],
    [archived, background, onOpenInTab, pinned, feedback.copy],
  );

  if (!row) {
    return null;
  }

  const hasPending = row.pendingInteractionCount > 0;
  const isRunning = row.status === 'running' || background > 0;
  const displayProject = projectTitle?.trim() || '未分配项目';
  const monogram = isDefaultProject ? '' : projectMonogram(projectTitle);
  const relativeTime = formatCompactRelativeTime(row.updatedAt || row.createdAt);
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
            projectName={displayProject}
            timestamp={relativeTime}
            statusBadge={statusBadge}
            pinned={pinned}
            unread={false}
            meta={compactWorkdir(row.cwd) || row.lastMessagePreview || undefined}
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
        title="删除对话"
        description={`将删除「${title}」及其中的消息。`}
        confirmLabel="删除"
        variant="destructive"
        onConfirm={removeConversation}
      />
    </>
  );
});
