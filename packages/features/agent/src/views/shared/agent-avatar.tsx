import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { AgentMedallion, Avatar } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ComponentProps } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { statuses } from './agent-presentation';

const medallionSizes: Partial<
  Record<NonNullable<AgentAvatarProps['size']>, 'breadcrumb' | 'hero' | 'profile' | 'navigation'>
> = { xs: 'breadcrumb', detail: 'hero', profile: 'profile', navigation: 'navigation' };

interface AgentAvatarProps {
  agentId?: string;
  draftKey?: string;
  size?: ComponentProps<typeof Avatar>['size'] | 'navigation';
  showStatus?: boolean;
}

export const AgentAvatar = observer(function AgentAvatar({
  agentId,
  draftKey,
  size,
  showStatus,
}: AgentAvatarProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = agentId ? service.agent(agentId) : undefined;
  const draft = draftKey ? service.draft(draftKey)?.draft.input : undefined;
  const record = agent ?? draft;
  const avatar = record?.avatar ?? '';
  const status = agentId && showStatus ? service.agents.statuses.get(agentId) : undefined;
  const medallionSize = size ? medallionSizes[size] : undefined;
  const emoji = avatar.startsWith('emoji:') ? avatar.slice(6) : undefined;
  if (medallionSize) {
    return (
      <AgentMedallion
        name={record?.name || t('agent')}
        src={service.avatarUrl(avatar)}
        emoji={emoji}
        size={medallionSize}
        status={status === 'provider_not_installed' ? 'unavailable' : status || undefined}
      />
    );
  }
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar
        name={record?.name || t('agent')}
        src={service.avatarUrl(avatar)}
        fallback={emoji}
        size={size === 'navigation' ? 'sm' : size}
        decorative
      />
      {status && (
        <span
          aria-hidden="true"
          className={`absolute -right-0.5 bottom-0 size-2.5 rounded-full ring-shadow-status ${statuses[status].dot}`}
        />
      )}
    </span>
  );
});
