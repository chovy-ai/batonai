import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Spinner, Tooltip } from '@batonai/ui/components';
import { ArrowUp, Ellipsis, GripVertical, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type DragEventHandler, useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';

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
  const { sideConversationEntries } = useConversationCapabilities();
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
  const showSideTransfer = Boolean(sideConversationEntries && onTransfer && editable);
  const secondaryActions = useMemo<MenuEntry[]>(() => {
    const entries: MenuEntry[] = [];
    if (previousId || nextId) {
      entries.push(
        { id: 'up', label: '上移', onSelect: moveUp, disabled: !previousId },
        { id: 'down', label: '下移', onSelect: moveDown, disabled: !nextId },
      );
    }
    if (showSideTransfer) {
      entries.push({
        id: 'side',
        label: '移到旁支并发送',
        onSelect: transfer,
      });
    }
    return entries;
  }, [nextId, previousId, showSideTransfer]);
  return (
    <li
      data-submission-id={id}
      data-drop-target={dropTarget || undefined}
      className="group flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-caption motion-safe:transition-colors hover:bg-hover data-drop-target:bg-selection"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <Button
        size="icon-xs"
        variant="subtle"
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
      <span className="min-w-0 flex-1 truncate text-foreground">
        {item?.text || item?.files[0]?.name || item?.paths[0]?.path || '待发送消息'}
      </span>
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          size="xs"
          variant="subtle"
          disabled={blocked}
          aria-label={switching ? '正在切换到此消息' : '立即发送'}
          onClick={sendNow}
        >
          {switching ? <Spinner size="sm" /> : <ArrowUp size={12} aria-hidden="true" />}
          <span>立即发送</span>
        </Button>
        {editable && (
          <Button size="xs" variant="subtle" disabled={blocked} onClick={edit}>
            编辑
          </Button>
        )}
        <Tooltip content="取消排队">
          <Button
            size="icon-xs"
            variant="subtle"
            disabled={blocked}
            aria-label="取消排队"
            onClick={remove}
          >
            <X size={12} aria-hidden="true" />
          </Button>
        </Tooltip>
        {secondaryActions.length > 0 && (
          <DropdownMenu
            align="end"
            width="compact"
            items={secondaryActions}
            trigger={
              <Button size="icon-xs" variant="subtle" aria-label="更多排队操作" disabled={blocked}>
                <Ellipsis />
              </Button>
            }
          />
        )}
      </div>
    </li>
  );
});
