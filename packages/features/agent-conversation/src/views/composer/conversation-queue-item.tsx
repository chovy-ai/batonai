import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationQueuedMessage,
  ConversationQueuedMessageActions,
  type MenuEntry,
} from '@batonai/ui/components';
import { Bot, GripVertical } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type DragEventHandler, useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { conversationMessages } from '../i18n';

interface ConversationQueueItemProps {
  readonly id: string;
  readonly conversationId: string;
  readonly revision: number;
  readonly previousId?: string;
  readonly nextId?: string;
  readonly blocked: boolean;
  readonly switching: boolean;
  readonly dropTarget: boolean;
  readonly onDragStart: DragEventHandler<HTMLButtonElement>;
  readonly onDragEnd: DragEventHandler<HTMLButtonElement>;
  readonly onDragOver: DragEventHandler<HTMLLIElement>;
  readonly onDrop: DragEventHandler<HTMLLIElement>;
  readonly onEdit: () => void;
  readonly onTransfer?: (submissionId: string, revision: number) => void;
}

export const ConversationQueueItem = observer(function ConversationQueueItem({
  id,
  conversationId,
  revision,
  previousId,
  nextId,
  blocked,
  switching,
  dropTarget,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onEdit,
  onTransfer,
}: ConversationQueueItemProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const { sideConversationEntries } = useConversationCapabilities();
  const submission = service.conversation(conversationId)?.submissions.get(id);
  const item = submission?.item;
  const composer = service.composer(conversationId);
  const editing = composer.queueEdit?.submissionId === id;
  const locked = blocked || Boolean(composer.queueEdit);
  const cancel = usePersistCallback(() => service.cancelQueuedEdit(conversationId));
  const labels = useMemo(
    () => ({
      send: switching ? t('queueSwitching') : t('queueSendNow'),
      edit: t('edit'),
      remove: t('queueCancel'),
      more: t('queueMoreActions'),
      editing: t('queueEditing'),
      cancel: t('queueEditCancel'),
    }),
    [switching, t],
  );
  // A wake message from a finished task is the daemon's, not the user's input.
  const editable = Boolean(item) && item?.kind !== 'delegation';
  const paused = service.conversation(conversationId)?.queue.paused;
  const pause = usePersistCallback(() => service.pauseQueue(conversationId));
  const resume = usePersistCallback(() => service.resumeQueue(conversationId));
  const sendNow = usePersistCallback(() => service.sendQueuedNow(conversationId, id, revision));
  const edit = usePersistCallback(async () => {
    if (await service.editQueued(conversationId, id, revision)) {
      onEdit();
    }
  });
  const moveUp = usePersistCallback(() => {
    if (previousId) {
      service.moveQueued(conversationId, id, previousId, revision);
    }
  });
  const moveDown = usePersistCallback(() => {
    if (nextId) {
      service.moveQueued(conversationId, id, nextId, revision);
    }
  });
  const remove = usePersistCallback(() => service.removeQueued(conversationId, id));
  const transfer = usePersistCallback(() => onTransfer?.(id, revision));
  const showSideTransfer = Boolean(sideConversationEntries && onTransfer && editable);
  const secondaryActions = useMemo<MenuEntry[]>(() => {
    const entries: MenuEntry[] = [];
    if (previousId || nextId) {
      entries.push(
        { id: 'up', label: t('queueMoveUp'), onSelect: moveUp, disabled: !previousId },
        { id: 'down', label: t('queueMoveDown'), onSelect: moveDown, disabled: !nextId },
      );
    }
    if (showSideTransfer) {
      entries.push({
        id: 'side',
        label: t('queueTransferToSide'),
        onSelect: transfer,
      });
    }
    if (editable) {
      entries.push({
        id: 'pause',
        label: paused ? t('queueResume') : t('queuePause'),
        onSelect: paused ? resume : pause,
      });
    }
    return entries;
  }, [editable, paused, nextId, previousId, showSideTransfer, t]);
  return (
    <li
      data-submission-id={id}
      data-drop-target={dropTarget || undefined}
      className="group min-w-0 [&_button]:h-5.5 [&_button]:text-caption motion-safe:transition-colors data-drop-target:bg-selection"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <ConversationQueuedMessage
        text={item?.text || item?.files[0]?.name || item?.paths[0]?.path || t('queueItemFallback')}
        readOnly={!editable}
        editing={editing}
        prefix={!editable ? <Bot size={13} aria-hidden="true" /> : undefined}
        badge={!editable ? t('queueDaemonLocked') : undefined}
        dragHandle={
          <span className="flex shrink-0 opacity-45 motion-safe:transition-opacity group-hover:opacity-90 group-focus-within:opacity-90">
            <Button
              size="icon-xs"
              variant="subtle"
              draggable={!locked && Boolean(previousId || nextId)}
              disabled={locked || (!previousId && !nextId)}
              aria-label={t('queueDragReorder')}
              data-submission-id={id}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              tabIndex={-1}
            >
              <GripVertical size={13} />
            </Button>
          </span>
        }
        footer={
          editable && (
            <ConversationQueuedMessageActions
              blocked={editing ? composer.savingQueueEdit : locked}
              switching={switching}
              editing={editing}
              timestamp={
                submission
                  ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(
                      new Date(submission.createdAt),
                    )
                  : undefined
              }
              labels={labels}
              menu={secondaryActions}
              onSend={sendNow}
              onEdit={edit}
              onRemove={remove}
              onCancel={cancel}
            />
          )
        }
      />
    </li>
  );
});
