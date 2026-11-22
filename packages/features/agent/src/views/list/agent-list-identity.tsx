import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { AgentAvatar } from '../shared/agent-avatar';

interface AgentListIdentityProps {
  agentId: string;
}

export const AgentListIdentity = observer(function AgentListIdentity({
  agentId,
}: AgentListIdentityProps) {
  const agent = useService(IAgentService).agent(agentId);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <AgentAvatar agentId={agentId} size="sm" showStatus />
      <span className="shrink-0 font-medium">{agent?.name}</span>
      <span className="truncate text-caption text-muted-foreground">{agent?.description}</span>
    </span>
  );
});
