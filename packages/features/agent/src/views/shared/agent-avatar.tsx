import { useService } from '@batonai/bedrock/di/react';
import { Avatar } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ComponentProps } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { statuses } from './agent-presentation';

interface AgentAvatarProps {
  agentId?: string;
  draftKey?: string;
  size?: ComponentProps<typeof Avatar>['size'];
  showStatus?: boolean;
}

export const AgentAvatar = observer(function AgentAvatar({
  agentId,
  draftKey,
  size,
  showStatus,
}: AgentAvatarProps) {
  const service = useService(IAgentService);
  const record = agentId
    ? service.agent(agentId)
    : draftKey
      ? service.draft(draftKey)?.draft.input
      : undefined;
  const avatar = record?.avatar ?? '';
  const status = agentId && showStatus ? service.agents.statuses.get(agentId) : undefined;
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar
        name={record?.name || '智能体'}
        src={service.avatarUrl(avatar)}
        fallback={avatar.startsWith('emoji:') ? avatar.slice(6) : undefined}
        size={size}
        decorative
      />
      {status && (
        <span
          aria-hidden="true"
          className={`absolute -right-0.5 bottom-0 size-2.5 rounded-full border-2 border-card ${statuses[status].dot}`}
        />
      )}
    </span>
  );
});
