import { useService } from '@batonai/bedrock/di/react';
import { useLocale } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { formatAgentDate, providers } from '../shared/agent-presentation';

interface AgentListCellProps {
  agentId: string;
  field: 'provider' | 'model' | 'createdAt';
}

export const AgentListCell = observer(function AgentListCell({
  agentId,
  field,
}: AgentListCellProps) {
  const locale = useLocale();
  const agent = useService(IAgentService).agent(agentId);
  if (!agent) {
    return '—';
  }
  if (field === 'provider') {
    const { label, icon: Icon } = providers[agent.provider];
    return (
      <span className="inline-flex items-center gap-2">
        <Icon size={14} />
        {label}
      </span>
    );
  }
  return field === 'createdAt' ? formatAgentDate(agent.createdAt, locale) : agent.model || '—';
});
