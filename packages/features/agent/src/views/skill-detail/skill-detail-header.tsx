import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, PageHeader, Tooltip } from '@batonai/ui/components';
import {
  BookOpenText,
  Ellipsis,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Trash,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';

interface SkillDetailHeaderProps {
  skillId: string;
  inspectorOpen?: boolean;
  onInspectorOpenChange?: (open: boolean) => void;
  onOpenList: () => void;
  onOverview: () => void;
  onAdd: () => void;
  onDelete: () => void;
}

export const SkillDetailHeader = observer(function SkillDetailHeader({
  skillId,
  inspectorOpen,
  onInspectorOpenChange,
  onOpenList,
  onOverview,
  onAdd,
  onDelete,
}: SkillDetailHeaderProps) {
  const service = useService(IAgentService);
  const model = service.skill(skillId);
  const skill = model?.skill;
  const path = model?.selectedFile;
  const toggle = usePersistCallback(() => onInspectorOpenChange?.(!inspectorOpen));
  const openList = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onOpenList();
  });
  const overview = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onOverview();
  });
  const name = skill?.name ?? '技能详情';
  const crumbs = useMemo(
    () => [
      { label: '技能', href: '/skills', onClick: openList },
      ...(path
        ? [{ label: name, href: `/skills/${encodeURIComponent(skillId)}`, onClick: overview }]
        : []),
    ],
    [path, name, skillId],
  );
  const menu = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'delete',
        label: '删除技能',
        icon: <Trash />,
        variant: 'destructive',
        onSelect: onDelete,
      },
    ],
    [onDelete],
  );
  const inspectorLabel = inspectorOpen ? '收起属性面板' : '展开属性面板';

  return (
    <PageHeader
      variant="detail"
      title={path ?? name}
      breadcrumbs={crumbs}
      currentIcon={!path && <BookOpenText size={14} />}
      actions={
        skill && (
          <>
            <Button size="xs" onClick={onAdd} disabled={model?.saving}>
              <Plus />
              添加到智能体
            </Button>
            <DropdownMenu
              items={menu}
              align="end"
              trigger={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="更多操作"
                  disabled={model?.saving}
                >
                  <Ellipsis />
                </Button>
              }
            />
            {onInspectorOpenChange && (
              <Tooltip content={inspectorLabel}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={inspectorLabel}
                  aria-expanded={inspectorOpen}
                  onClick={toggle}
                >
                  {inspectorOpen ? <PanelRightClose /> : <PanelRightOpen />}
                </Button>
              </Tooltip>
            )}
          </>
        )
      }
    />
  );
});
