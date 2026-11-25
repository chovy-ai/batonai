import type { CollectionColumn } from '@batonai/ui/components';
import type { AgentMessageKey } from '../i18n';
import { AgentStatusLabel } from '../shared/agent-status-label';
import { AgentListCell } from './agent-list-cell';
import { AgentListIdentity } from './agent-list-identity';

export function getAgentListColumns(
  t: (key: AgentMessageKey) => string,
): readonly CollectionColumn<string>[] {
  return [
    {
      id: 'name',
      label: t('agent'),
      sortable: true,
      width: 'grow',
      render: (id) => <AgentListIdentity agentId={id} />,
    },
    {
      id: 'status',
      label: t('status'),
      width: 'lg',
      render: (id) => <AgentStatusLabel agentId={id} />,
    },
    {
      id: 'provider',
      label: t('provider'),
      width: 'xl',
      render: (id) => <AgentListCell agentId={id} field="provider" />,
    },
    {
      id: 'model',
      label: t('model'),
      width: 'xl',
      priority: 'secondary',
      render: (id) => <AgentListCell agentId={id} field="model" />,
    },
    {
      id: 'created_at',
      label: t('createdAt'),
      width: 'xl',
      priority: 'secondary',
      sortable: true,
      render: (id) => <AgentListCell agentId={id} field="createdAt" />,
    },
  ];
}
