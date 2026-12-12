import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Badge, TruncatedText } from '@batonai/ui/components';
import { ShieldCheck } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentAvatar } from '../shared/agent-avatar';
import { providers } from '../shared/agent-presentation';
import { AgentStatusLabel } from '../shared/agent-status-label';

export const AgentIdentity = observer(function AgentIdentity({ agentId }: { agentId: string }) {
  const t = useTranslator(agentMessages);
  const agent = useService(IAgentService).agent(agentId);
  if (!agent) {
    return null;
  }
  const provider = providers[agent.provider];
  const permission =
    agent.permissionMode === 'auto'
      ? t('permissionAutoLabel')
      : agent.permissionMode === 'default'
        ? t('permissionDefaultLabel')
        : t('permissionFullAccessLabel');
  return (
    <header className="flex min-w-0 items-start gap-4.5">
      <div className="pt-0.5">
        <AgentAvatar agentId={agentId} size="detail" showStatus />
      </div>
      <div className="min-w-0 flex-1">
        <h1 className="text-agent-hero font-semibold">
          <TruncatedText text={agent.name} />
        </h1>
        {agent.description && (
          <p className="relative -top-px mt-0.5 text-body text-muted-foreground">
            <TruncatedText text={agent.description} />
          </p>
        )}
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2">
          <Badge
            variant={agent.archivedAt ? 'soft' : 'success'}
            size="pill"
            className="min-w-12.75 px-2"
          >
            <AgentStatusLabel agentId={agentId} compact />
          </Badge>
          <Badge variant="soft" size="meta" className="gap-1.5 pr-1.5 text-caption">
            <provider.icon size={13} />
            <span className="text-foreground">{provider.label}</span>
          </Badge>
          <Badge variant="soft" size="meta" className="min-w-31">
            <span className="max-w-48 truncate font-mono text-subtle-foreground">
              {agent.model || t('defaultModel')}
            </span>
          </Badge>
          <Badge variant="soft" size="meta" className="min-w-20.5 gap-1.5">
            <ShieldCheck size={12.5} />
            {permission}
          </Badge>
        </div>
      </div>
    </header>
  );
});
