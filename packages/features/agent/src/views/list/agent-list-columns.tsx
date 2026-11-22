import type { CollectionColumn } from '@batonai/ui/components';
import { AgentStatusLabel } from '../shared/agent-status-label';
import { AgentListCell } from './agent-list-cell';
import { AgentListIdentity } from './agent-list-identity';

export const agentListColumns: readonly CollectionColumn<string>[] = [
  {
    id: 'name',
    label: '智能体',
    sortable: true,
    width: 'grow',
    render: (id) => <AgentListIdentity agentId={id} />,
  },
  { id: 'status', label: '状态', width: 'lg', render: (id) => <AgentStatusLabel agentId={id} /> },
  {
    id: 'provider',
    label: 'Provider',
    width: 'xl',
    render: (id) => <AgentListCell agentId={id} field="provider" />,
  },
  {
    id: 'model',
    label: '模型',
    width: 'xl',
    priority: 'secondary',
    render: (id) => <AgentListCell agentId={id} field="model" />,
  },
  {
    id: 'created_at',
    label: '创建时间',
    width: 'xl',
    priority: 'secondary',
    sortable: true,
    render: (id) => <AgentListCell agentId={id} field="createdAt" />,
  },
];
