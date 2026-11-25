import type { CollectionColumn } from '@batonai/ui/components';
import type { AgentMessageKey } from '../i18n';
import { SkillListCell } from './skill-list-cell';
import { skillColumnLabelKeys } from './skill-list-design';

export function getSkillListColumns(
  t: (key: AgentMessageKey) => string,
): readonly CollectionColumn<string>[] {
  return [
    {
      id: 'name',
      label: t(skillColumnLabelKeys.name),
      width: 'grow',
      sortable: true,
      render: (skillId) => <SkillListCell skillId={skillId} column="name" />,
    },
    {
      id: 'agents',
      label: t(skillColumnLabelKeys.agents),
      width: 'xl',
      render: (skillId) => <SkillListCell skillId={skillId} column="agents" />,
    },
    {
      id: 'updated_at',
      label: t(skillColumnLabelKeys.updated_at),
      width: 'lg',
      sortable: true,
      render: (skillId) => <SkillListCell skillId={skillId} column="updated_at" />,
    },
    {
      id: 'created_at',
      label: t(skillColumnLabelKeys.created_at),
      width: 'lg',
      sortable: true,
      priority: 'secondary',
      render: (skillId) => <SkillListCell skillId={skillId} column="created_at" />,
    },
  ];
}
