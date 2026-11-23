import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Spinner } from '@batonai/ui/components';
import { Ellipsis, GripVertical } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type DragEventHandler, useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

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
  const service = useService(IAgentConversationService);
  const item = service.conversation(conversationId)?.submissions.get(id)?.item;
  // A wake message from a finished task is the daemon's, not the user's input.
  const editable = Boolean(item) && item?.kind !== 'delegation';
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
  const actions = useMemo<MenuEntry[]>(
    () => [
      { id: 'send-now', label: '立即发送', onSelect: sendNow },
      { id: 'edit', label: '移回输入框编辑', onSelect: edit, disabled: !editable },
      {
        id: 'side',
        label: '移到旁支并发送',
        onSelect: transfer,
        disabled: !onTransfer || !editable,
      },
      { id: 'up', label: '上移', onSelect: moveUp, disabled: !previousId },
      { id: 'down', label: '下移', onSelect: moveDown, disabled: !nextId },
      { id: 'remove', label: '取消排队', onSelect: remove, variant: 'destructive' },
    ],
    [editable, previousId, nextId, onTransfer],
  );
  return (
    <li
      data-submission-id={id}
      data-drop-target={dropTarget || undefined}
      className="flex min-w-0 items-center gap-1 rounded-md px-2 text-caption data-drop-target:bg-selection"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <Button
        size="icon-xs"
        variant="ghost"
        draggable={!blocked && Boolean(previousId || nextId)}
        disabled={blocked || (!previousId && !nextId)}
        aria-label="拖动调整顺序"
        data-submission-id={id}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        tabIndex={-1}
      >
        <GripVertical />
      </Button>
      <span className="min-w-0 flex-1 truncate">
        {item?.text || item?.files[0]?.name || item?.paths[0]?.path || '待发送消息'}
      </span>
      <DropdownMenu
        align="end"
        width="compact"
        items={actions}
        trigger={
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={switching ? '正在切换到此消息' : '排队消息操作'}
            disabled={blocked}
          >
            {switching ? <Spinner size="sm" /> : <Ellipsis />}
          </Button>
        }
      />
    </li>
  );
});
