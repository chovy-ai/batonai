import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Spinner, Tooltip } from '@batonai/ui/components';
import { ArrowUp, Bot, Ellipsis, GripVertical, X } from '@batonai/ui/icons';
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
    return entries;
  }, [nextId, previousId, showSideTransfer, t]);
  return (
    <li
      data-submission-id={id}
      data-drop-target={dropTarget || undefined}
      className="group [&_button]:h-5.5 [&_button]:text-interaction flex min-h-8 min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-caption motion-safe:transition-colors hover:bg-hover focus-within:bg-hover data-drop-target:bg-selection"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <span className="flex shrink-0 opacity-45 motion-safe:transition-opacity group-hover:opacity-90 group-focus-within:opacity-90">
        <Button
          size="icon-xs"
          variant="subtle"
          draggable={!blocked && Boolean(previousId || nextId)}
          disabled={blocked || (!previousId && !nextId)}
          aria-label={t('queueDragReorder')}
          data-submission-id={id}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          tabIndex={-1}
        >
          {editable ? <GripVertical size={13} /> : <Bot size={13} />}
        </Button>
      </span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground motion-safe:transition-colors group-hover:text-foreground group-focus-within:text-foreground">
        {item?.text || item?.files[0]?.name || item?.paths[0]?.path || t('queueItemFallback')}
      </span>
      <div
        data-visible={switching || undefined}
        data-switching={switching || undefined}
        className="data-switching:[&>button:first-child]:bg-info data-switching:[&>button:first-child]:ring-shadow-accent data-switching:[&>button:first-child]:opacity-100 data-switching:[&>button:not(:first-child)]:hidden data-switching:[&>button:first-child_span]:text-info-foreground pointer-events-none flex shrink-0 items-center gap-0.5 opacity-0 motion-safe:transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 data-visible:pointer-events-auto data-visible:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100"
      >
        <Button
          size="xs"
          variant="outline"
          shape="pill"
          disabled={blocked}
          aria-label={switching ? t('queueSwitching') : t('queueSendNow')}
          onClick={sendNow}
        >
          {switching ? <Spinner size="sm" /> : <ArrowUp aria-hidden="true" />}
          <span className="font-medium text-foreground">
            {switching ? t('queueSwitching') : t('queueSendNow')}
          </span>
        </Button>
        {editable && (
          <Button size="xs" variant="ghost" disabled={blocked} onClick={edit}>
            <span className="text-muted-foreground">{t('edit')}</span>
          </Button>
        )}
        <Tooltip content={t('queueCancel')}>
          <Button
            size="icon-xs"
            variant="subtle"
            disabled={blocked}
            aria-label={t('queueCancel')}
            onClick={remove}
          >
            <X aria-hidden="true" />
          </Button>
        </Tooltip>
        {secondaryActions.length > 0 && (
          <DropdownMenu
            align="end"
            width="compact"
            items={secondaryActions}
            trigger={
              <Button
                size="icon-xs"
                variant="subtle"
                aria-label={t('queueMoreActions')}
                disabled={blocked}
              >
                <Ellipsis />
              </Button>
            }
          />
        )}
      </div>
    </li>
  );
});
