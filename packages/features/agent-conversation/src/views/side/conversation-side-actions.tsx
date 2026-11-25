import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Tooltip } from '@batonai/ui/components';
import { Maximize2, Minimize2, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface Props {
  readonly conversationId: string;
  readonly onOpenWeb: () => void;
}

export const ConversationSideActions = observer(function ConversationSideActions({
  conversationId,
  onOpenWeb,
}: Props) {
  const service = useService(IAgentConversationService);
  const expanded = service.sideLayout(conversationId).expanded === true;
  const toggle = usePersistCallback(() => service.setSideExpanded(conversationId, !expanded));
  const openFile = usePersistCallback(() => void service.chooseSidePreview(conversationId, 'file'));
  const openFolder = usePersistCallback(
    () => void service.chooseSidePreview(conversationId, 'directory'),
  );
  const showSides = usePersistCallback(() =>
    service.activateSideTab(conversationId, { kind: 'sides', key: 'sides' }),
  );
  const actions = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'file', label: '打开文件…', onSelect: openFile },
      { id: 'folder', label: '打开文件夹…', onSelect: openFolder },
      { id: 'web', label: '打开网页预览…', onSelect: onOpenWeb },
      { id: 'side', label: '查看旁支对话', onSelect: showSides },
    ],
    [onOpenWeb],
  );
  return (
    <div className="flex shrink-0 items-center gap-0.5 pr-1">
      <DropdownMenu
        align="end"
        items={actions}
        trigger={
          <Button size="icon-xs" variant="ghost" aria-label="添加右侧内容">
            <Plus aria-hidden="true" />
          </Button>
        }
      />
      <Tooltip content={expanded ? '恢复并排显示' : '展开右侧面板'}>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={expanded ? '恢复并排显示' : '展开右侧面板'}
          aria-pressed={expanded}
          onClick={toggle}
        >
          {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </Button>
      </Tooltip>
    </div>
  );
});
