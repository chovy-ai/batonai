import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationQueuedMessage,
  ConversationQueuedMessageActions,
  type MenuEntry,
} from '@batonai/ui/components';
import { GripVertical } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  ISessionBaseService,
  type SessionQueueItemProps,
} from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

export const ConversationQueueItem = observer(function ConversationQueueItem({
  id,
  sessionKey,
  readOnly,
  editing = false,
  locked: inputLocked = false,
  saving = false,
  sideEntries = false,
  onCancel,
  dropTarget,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onEdit,
  onTransfer,
}: SessionQueueItemProps) {
  const cancel = usePersistCallback(() => onCancel?.());
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const session = service.session(sessionKey);
  const queue = session?.queue;
  const revision = queue?.revision ?? 0;
  const visibleIds =
    queue?.submissionIds.filter(
      (key) => session?.submissions.get(key)?.item.kind !== 'delegation',
    ) ?? [];
  const index = visibleIds.indexOf(id);
  const previousId = visibleIds[index - 1];
  const nextId = visibleIds[index + 1];
  const blocked = Boolean(queue?.prioritySubmissionId);
  const switching = queue?.prioritySubmissionId === id;
  const submission = service.session(sessionKey)?.submissions.get(id);
  const item = submission?.item;
  const locked = readOnly || blocked || inputLocked;
  const running = Boolean(session?.activeTurnId);
  const labels = useMemo(
    () => ({
      send: switching
        ? t('queueSwitching')
        : running
          ? t('queueInterruptAndSend')
          : t('queueSendNow'),
      edit: t('edit'),
      remove: t('queueCancel'),
      more: t('queueMoreActions'),
      editing: t('queueEditing'),
      cancel: t('queueEditCancel'),
    }),
    [switching, running, t],
  );
  const editable = Boolean(item);
  const paused = service.session(sessionKey)?.queue.paused;
  const pause = usePersistCallback(() => service.pauseQueue(sessionKey));
  const resume = usePersistCallback(() => service.resumeQueue(sessionKey));
  const sendNow = usePersistCallback(() =>
    service.sendQueuedNow(sessionKey, id, revision, session?.activeTurnId),
  );
  const edit = usePersistCallback(async () => {
    if (await service.editQueued(sessionKey, id, revision)) {
      onEdit();
    }
  });
  const moveUp = usePersistCallback(() => {
    if (previousId) {
      service.moveQueued(sessionKey, id, previousId, revision);
    }
  });
  const moveDown = usePersistCallback(() => {
    if (nextId) {
      service.moveQueued(sessionKey, id, nextId, revision);
    }
  });
  const remove = usePersistCallback(() => service.removeQueued(sessionKey, id));
  const transfer = usePersistCallback(() => onTransfer?.(id, revision));
  const showSideTransfer = Boolean(sideEntries && onTransfer && editable);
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
        editing={editing}
        dragHandle={
          !readOnly && (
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
          )
        }
        footer={
          !readOnly &&
          editable && (
            <ConversationQueuedMessageActions
              blocked={editing ? saving : locked}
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
