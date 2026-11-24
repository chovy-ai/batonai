import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  ContextMenu,
  ConversationListItem,
  CopyFeedbackIcon,
  Dialog,
  DropdownMenu,
  Input,
  type MenuEntry,
  RunStatusIcon,
  Spinner,
  toast,
} from '@batonai/ui/components';
import { ClaudeLogo, OpenAIBlossom, Pin } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { archiveWithFeedback } from './conversation-archive-feedback';

interface ConversationListRowProps {
  readonly conversationId: string;
  readonly selected: boolean;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab: (id: string) => void;
}

export const ConversationListRow = observer(function ConversationListRow({
  conversationId,
  selected,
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
  const [rename, setRename] = useState(false);
  const [remove, setRemove] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [renameError, setRenameError] = useState<string>();
  const open = usePersistCallback(() => onOpen(conversationId));
  const openInTab = usePersistCallback(() => onOpenInTab(conversationId));
  const startRename = usePersistCallback(() => {
    setName(title);
    setRenameError(undefined);
    setRename(true);
  });
  const saveName = usePersistCallback(async () => {
    const value = name.trim();
    if (!value || saving) {
      return;
    }
    setSaving(true);
    setRenameError(undefined);
    const error = await service.rename(conversationId, value);
    setSaving(false);
    if (error) {
      setRenameError(error.message);
    } else {
      setRename(false);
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
      { id: 'open', label: '在新标签打开', onSelect: openInTab },
      { id: 'pin', label: pinned ? '取消置顶' : '置顶', onSelect: togglePin },
      { id: 'rename', label: '重命名', onSelect: startRename },
      { id: 'copy', label: '复制会话 ID', onSelect: feedback.copy },
      { id: 'archive', label: archived ? '取消归档' : '归档', onSelect: archive },
      ...(background > 0
        ? [{ id: 'stop-background', label: '停止后台任务', onSelect: stopBackground }]
        : []),
      { id: 'remove', label: '删除对话', variant: 'destructive', onSelect: () => setRemove(true) },
    ],
    [archived, background, pinned, feedback.copy],
  );
  const updateName = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setName(event.target.value);
  });
  if (!row) {
    return null;
  }
  const status = row.pendingInteractionCount
    ? 'pending'
    : row.status === 'running'
      ? 'running'
      : undefined;
  return (
    <>
      <ContextMenu items={items}>
        <div className="min-w-0">
          <ConversationListItem
            title={title}
            summary={row.lastMessagePreview}
            selected={selected}
            leading={row.provider === 'codex' ? <OpenAIBlossom /> : <ClaudeLogo />}
            trailing={
              (pinned || status || unread || background > 0) && (
                <span className="flex items-center gap-1">
                  {pinned && <Pin size={12} role="img" aria-label="已置顶" />}
                  {unread && (
                    <span
                      className="size-2 rounded-full bg-primary"
                      role="img"
                      aria-label="有未读回复"
                    />
                  )}
                  {status && <RunStatusIcon status={status} />}
                  {!status && background > 0 && (
                    <span role="status" aria-label={`后台运行中：${title}（${background}）`}>
                      <RunStatusIcon status="running" decorative />
                    </span>
                  )}
                </span>
              )
            }
            onSelect={open}
            actionsVisible={feedback.status !== 'idle'}
            actions={
              <DropdownMenu
                align="end"
                items={items}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`${title}的操作`}>
                    <CopyFeedbackIcon status={feedback.status} idle="menu" />
                  </Button>
                }
              />
            }
          />
          <span role="status" className="sr-only">
            {feedback.announcement}
          </span>
        </div>
      </ContextMenu>
      <Dialog
        open={rename}
        onOpenChange={setRename}
        title="重命名对话"
        busy={saving}
        footer={
          <Button
            disabled={saving || !name.trim()}
            aria-busy={saving || undefined}
            onClick={saveName}
          >
            {saving && <Spinner size="sm" />}
            {saving ? '正在保存…' : '保存'}
          </Button>
        }
      >
        <Input
          aria-label="对话标题"
          value={name}
          onChange={updateName}
          disabled={saving}
          autoFocus
        />
        {renameError && (
          <p className="text-caption text-destructive" role="alert">
            {renameError}
          </p>
        )}
      </Dialog>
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
