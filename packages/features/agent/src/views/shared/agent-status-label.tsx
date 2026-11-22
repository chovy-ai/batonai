import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { statuses } from './agent-presentation';

interface AgentStatusLabelProps {
  agentId: string;
}

export const AgentStatusLabel = observer(function AgentStatusLabel({
  agentId,
}: AgentStatusLabelProps) {
  const status = useService(IAgentService).agents.statuses.get(agentId);
  if (!status) {
    return '—';
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${statuses[status].dot}`}
      />
      <span className="truncate">{statuses[status].label}</span>
    </span>
  );
});
