import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  type MenuEntry,
  PageHeader,
  Tooltip,
  toast,
} from '@batonai/ui/components';
import {
  Copy,
  Ellipsis,
  Folder,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Settings,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { AgentAvatar } from '../shared/agent-avatar';
import { reportedFailure } from '../shared/agent-presentation';

interface AgentDetailHeaderProps {
  agentId: string;
  inspectorOpen: boolean;
  onInspectorOpenChange: (open: boolean) => void;
  onOpenList: () => void;
  onSettings: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
}

export const AgentDetailHeader = observer(function AgentDetailHeader({
  agentId,
  inspectorOpen,
  onInspectorOpenChange,
  onOpenList,
  onSettings,
  onDuplicate,
  onArchive,
}: AgentDetailHeaderProps) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const archived = Boolean(agent?.archivedAt);
  const copy = usePersistCallback(() => {
    void navigator.clipboard.writeText(agentId).then(
      () => toast.success('已复制智能体 ID'),
      () => toast.error('无法复制智能体 ID'),
    );
  });
  const toggle = usePersistCallback(() => onInspectorOpenChange(!inspectorOpen));
  const restore = usePersistCallback(() => void service.restore(agentId).catch(reportedFailure));
  const openCrumb = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onOpenList();
  });
  const crumbs = useMemo(() => [{ label: '智能体', href: '/agents', onClick: openCrumb }], []);
  const menu = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'settings', label: '设置', icon: <Settings />, onSelect: onSettings },
      { id: 'copy', label: '复制智能体 ID', icon: <Copy />, onSelect: copy },
      { id: 'duplicate', label: '复制一个', onSelect: onDuplicate },
      { id: 'separator', type: 'separator' },
      archived
        ? { id: 'restore', label: '恢复', icon: <RotateCcw />, onSelect: restore }
        : {
            id: 'archive',
            label: '归档智能体',
            icon: <Folder />,
            variant: 'destructive',
            onSelect: onArchive,
          },
    ],
    [onSettings, onDuplicate, archived, onArchive],
  );

  return (
    <PageHeader
      variant="detail"
      breadcrumbs={crumbs}
      currentIcon={agent && <AgentAvatar agentId={agentId} size="xs" />}
      title={agent?.name ?? '智能体详情'}
      actions={
        agent && (
          <>
            {!archived && (
              <Tooltip content="设置">
                <Button size="icon-sm" variant="ghost" aria-label="设置" onClick={onSettings}>
                  <Settings />
                </Button>
              </Tooltip>
            )}
            <DropdownMenu
              items={menu}
              align="end"
              trigger={
                <Button size="icon-sm" variant="ghost" aria-label="更多操作">
                  <Ellipsis />
                </Button>
              }
            />
            <Tooltip content={inspectorOpen ? '收起属性面板' : '展开属性面板'}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={inspectorOpen ? '收起属性面板' : '展开属性面板'}
                aria-expanded={inspectorOpen}
                onClick={toggle}
              >
                {inspectorOpen ? <PanelRightClose /> : <PanelRightOpen />}
              </Button>
            </Tooltip>
          </>
        )
      }
    />
  );
});
