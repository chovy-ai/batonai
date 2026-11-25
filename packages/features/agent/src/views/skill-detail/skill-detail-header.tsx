import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, PageHeader, Tooltip } from '@batonai/ui/components';
import {
  BookOpen,
  Ellipsis,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Trash,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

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
  const t = useTranslator(agentMessages);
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
  const name = skill?.name ?? t('skillDetailFallback');
  const crumbs = useMemo(
    () => [
      { label: t('skill'), href: '/skills', onClick: openList },
      ...(path
        ? [{ label: name, href: `/skills/${encodeURIComponent(skillId)}`, onClick: overview }]
        : []),
    ],
    [t, path, name, skillId],
  );
  const menu = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'delete',
        label: t('deleteSkill'),
        icon: <Trash />,
        variant: 'destructive',
        onSelect: onDelete,
      },
    ],
    [t, onDelete],
  );
  const inspectorLabel = inspectorOpen ? t('collapseInspector') : t('expandInspector');

  return (
    <PageHeader
      variant="detail"
      title={path ?? name}
      breadcrumbs={crumbs}
      currentIcon={!path && <BookOpen size={14} />}
      actions={
        skill && (
          <>
            <Button size="xs" onClick={onAdd} disabled={model?.saving}>
              <Plus />
              {t('addToAgents')}
            </Button>
            <DropdownMenu
              items={menu}
              align="end"
              trigger={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t('moreActions')}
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
