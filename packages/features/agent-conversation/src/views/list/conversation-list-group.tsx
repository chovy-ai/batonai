import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Collapsible, DropdownMenu, type MenuEntry, toast } from '@batonai/ui/components';
import { Ellipsis, Folder, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationViewState } from '../conversation-view-state';
import { ConversationListRow } from './conversation-list-row';

const pageSize = 8;

interface ConversationListGroupProps {
  readonly groupKey: string;
  readonly title: string;
  readonly directory: string;
  readonly tabScope: object;
  readonly ids: readonly string[];
  readonly selectedId?: string;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab: (id: string) => void;
  readonly onNewConversation?: (directory: string) => void;
  readonly canHide?: boolean;
}

export const ConversationListGroup = observer(function ConversationListGroup({
  groupKey,
  title,
  directory,
  tabScope,
  ids,
  selectedId,
  onOpen,
  onOpenInTab,
  onNewConversation,
  canHide,
}: ConversationListGroupProps) {
  const service = useService(IAgentConversationService);
  const groups = conversationViewState(tabScope).groups;
  const [open, setOpen] = useState(groups.get(groupKey)?.open ?? true);
  const [limit, setLimit] = useState(groups.get(groupKey)?.limit ?? pageSize);
  const changeOpen = usePersistCallback((next: boolean) => {
    groups.set(groupKey, { open: next, limit });
    setOpen(next);
  });
  const more = usePersistCallback(() => {
    groups.set(groupKey, { open, limit: limit + pageSize });
    setLimit(limit + pageSize);
  });
  const visibleIds = ids.slice(0, limit);
  if (selectedId && ids.indexOf(selectedId) >= limit) {
    visibleIds.push(selectedId);
  }
  const createHere = usePersistCallback(() => onNewConversation?.(directory));
  const restore = usePersistCallback(() => service.setProjectHidden(groupKey, false));
  const hide = usePersistCallback(() => {
    if (service.setProjectHidden(groupKey, true)) {
      toast.success('已从列表移除项目', { action: { label: '撤销', onClick: restore } });
    }
  });
  const actions = useMemo<readonly MenuEntry[]>(
    () => [{ id: 'hide', label: '从列表移除', onSelect: hide }],
    [],
  );

  return (
    <Collapsible
      title={title}
      icon={<Folder />}
      appearance="plain"
      open={open}
      onOpenChange={changeOpen}
      actions={
        <>
          {directory && onNewConversation && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`在 ${title} 新建对话`}
              onClick={createHere}
            >
              <Plus aria-hidden="true" />
            </Button>
          )}
          {canHide && (
            <DropdownMenu
              items={actions}
              align="end"
              trigger={
                <Button variant="ghost" size="icon-xs" aria-label={`项目操作：${title}`}>
                  <Ellipsis aria-hidden="true" />
                </Button>
              }
            />
          )}
        </>
      }
    >
      <div className="grid min-w-0 gap-0.5">
        {visibleIds.map((id) => (
          <ConversationListRow
            key={id}
            conversationId={id}
            selected={id === selectedId}
            onOpen={onOpen}
            onOpenInTab={onOpenInTab}
          />
        ))}
        {visibleIds.length < ids.length && (
          <Button variant="ghost" size="sm" onClick={more}>
            加载更多
          </Button>
        )}
      </div>
    </Collapsible>
  );
});
