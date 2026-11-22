import type { CollectionColumn } from '@batonai/ui/components';
import { SkillListCell } from './skill-list-cell';
import { skillColumnLabels } from './skill-list-design';

export const skillListColumns: readonly CollectionColumn<string>[] = [
  {
    id: 'name',
    label: skillColumnLabels.name,
    width: 'grow',
    sortable: true,
    render: (skillId) => <SkillListCell skillId={skillId} column="name" />,
  },
  {
    id: 'agents',
    label: skillColumnLabels.agents,
    width: 'xl',
    render: (skillId) => <SkillListCell skillId={skillId} column="agents" />,
  },
  {
    id: 'updated_at',
    label: skillColumnLabels.updated_at,
    width: 'lg',
    sortable: true,
    render: (skillId) => <SkillListCell skillId={skillId} column="updated_at" />,
  },
  {
    id: 'created_at',
    label: skillColumnLabels.created_at,
    width: 'lg',
    sortable: true,
    priority: 'secondary',
    render: (skillId) => <SkillListCell skillId={skillId} column="created_at" />,
  },
];
