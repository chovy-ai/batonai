import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationSidebarRow,
  type ConversationSidebarRowLabels,
  type ConversationSidebarRowVariant,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { IConversationService } from '../conversation';
import { conversationListMessages } from './conversation-list-i18n';
import {
  formatCompactRelativeTime,
  formatCompactRunningDuration,
  resolveRowProject,
} from './conversation-sidebar-format';

export interface ConversationSidebarRowsProps {
  readonly items: IConversationService['list']['model']['conversations'];
  readonly inFolder?: boolean;
  readonly variant?: ConversationSidebarRowVariant;
  readonly environmentLabel?: string;
  readonly rowLabels: ConversationSidebarRowLabels;
  readonly minuteNow: number;
  readonly secondNow: number;
  readonly jumpIndexById: ReadonlyMap<string, number>;
  readonly showJumpHints: boolean;
  readonly renameRequestId?: string;
  readonly onRenameRequestHandled?: () => void;
  readonly onSelectConversation: (conversationId: string) => void;
  readonly onRequestDelete: (conversationId: string) => void;
}

export const ConversationSidebarRows = observer(function ConversationSidebarRows({
  items,
  inFolder = false,
  variant,
  environmentLabel,
  rowLabels,
  minuteNow,
  secondNow,
  jumpIndexById,
  showJumpHints,
  renameRequestId,
  onRenameRequestHandled,
  onSelectConversation,
  onRequestDelete,
}: ConversationSidebarRowsProps) {
  const list = useService(IConversationService).list;
  const locale = useLocale();
  const t = useTranslator(conversationListMessages);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [editingValue, setEditingValue] = useState('');

  const projectById = useMemo(
    () => new Map(list.model.projects.map((project) => [project.id, project])),
    [list.model.projects],
  );
  const projectByPath = useMemo(
    () => new Map(list.model.projects.map((project) => [project.path, project])),
    [list.model.projects],
  );

  const handleStartRename = usePersistCallback((conversationId: string) => {
    const target = list.model.conversations.find((item) => item.conversationId === conversationId);
    setEditingId(conversationId);
    setEditingValue(target?.title ?? '');
  });

  useEffect(() => {
    if (!renameRequestId) {
      return;
    }
    if (items.some((item) => item.conversationId === renameRequestId)) {
      handleStartRename(renameRequestId);
      onRenameRequestHandled?.();
    }
  }, [items, onRenameRequestHandled, renameRequestId]);

  const handleCommitRename = usePersistCallback((conversationId: string) => {
    const next = editingValue.trim();
    setEditingId(undefined);
    if (next) {
      void list.rename(conversationId, next);
    }
  });

  const handleCancelRename = usePersistCallback(() => setEditingId(undefined));
  const handleTogglePin = usePersistCallback((id: string, pinned: boolean) => {
    void list.pin(id, pinned);
  });
  const handleToggleArchive = usePersistCallback((id: string, archived: boolean) => {
    void (archived ? list.archive(id) : list.restore(id));
  });
  const handleFilterProject = usePersistCallback((id: string) => {
    const target = list.model.conversations.find((item) => item.conversationId === id);
    if (target?.projectId) {
      list.selectProjectFilter(target.projectId, false);
    }
  });
  const handleCopyPath = usePersistCallback((id: string) => {
    const target = list.model.conversations.find((item) => item.conversationId === id);
    if (target?.cwd && typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(target.cwd);
    }
  });
  const handleOpenInEditor = usePersistCallback((id: string) => {
    const target = list.model.conversations.find((item) => item.conversationId === id);
    if (target?.cwd) {
      void list.openProjectInEditor(target.cwd);
    }
  });
  const handleCopyId = usePersistCallback((id: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(id);
    }
  });

  return (
    <>
      {items.map((item) => {
        const status = list.statusOf(item);
        const timestamp = formatCompactRelativeTime(
          item.lastTurnSentAt ?? item.updatedAt,
          minuteNow,
          locale,
        );
        const runningDuration =
          status === 'running'
            ? formatCompactRunningDuration(item.lastTurnSentAt ?? item.updatedAt, secondNow, locale)
            : undefined;
        const backgroundTasksLabel =
          item.backgroundTasks && item.backgroundTasks > 0
            ? t('backgroundTasksCount', { count: item.backgroundTasks })
            : undefined;

        const project = resolveRowProject(item.projectId, item.cwd, projectById, projectByPath);

        return (
          <ConversationSidebarRow
            key={item.conversationId}
            id={item.conversationId}
            title={item.title}
            preview={item.lastMessagePreview}
            timestamp={timestamp}
            runningDuration={runningDuration}
            projectTitle={project.title}
            projectIconDataUrl={project.iconDataUrl}
            environmentLabel={environmentLabel}
            cwd={item.cwd}
            provider={item.provider}
            backgroundTasks={item.backgroundTasks}
            status={status}
            variant={variant}
            active={list.model.activeConversationId === item.conversationId}
            pinned={item.pinned}
            archived={item.archived}
            inFolder={inFolder}
            editing={editingId === item.conversationId}
            editingValue={editingValue}
            jumpIndex={jumpIndexById.get(item.conversationId)}
            showJumpHints={showJumpHints}
            draggableEnabled
            labels={
              backgroundTasksLabel
                ? { ...rowLabels, backgroundTasksCount: backgroundTasksLabel }
                : rowLabels
            }
            onSelect={onSelectConversation}
            onStartRename={handleStartRename}
            onChangeRename={setEditingValue}
            onCommitRename={handleCommitRename}
            onCancelRename={handleCancelRename}
            onTogglePin={handleTogglePin}
            onToggleArchive={handleToggleArchive}
            onFilterProject={item.projectId ? handleFilterProject : undefined}
            onCopyPath={item.cwd ? handleCopyPath : undefined}
            onOpenInEditor={item.cwd ? handleOpenInEditor : undefined}
            onCopyId={handleCopyId}
            onRemove={onRequestDelete}
          />
        );
      })}
    </>
  );
});
