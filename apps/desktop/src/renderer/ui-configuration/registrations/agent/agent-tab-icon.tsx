import { AgentAvatar } from '@batonai/feature-agent/views';
import { observer } from 'mobx-react-lite';

interface AgentTabIconProps {
  agentId: string;
}

export const AgentTabIcon = observer(function AgentTabIcon({ agentId }: AgentTabIconProps) {
  return <AgentAvatar agentId={agentId} size="xs" />;
});
