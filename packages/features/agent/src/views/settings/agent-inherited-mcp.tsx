import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, SettingsSection, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { providers } from '../shared/agent-presentation';
import { AgentInheritedMcpRow } from './agent-inherited-mcp-row';

export const AgentInheritedMcp = observer(function AgentInheritedMcp({
  agentId,
}: {
  agentId: string;
}) {
  const service = useService(IAgentService);
  const t = useTranslator(agentMessages);
  const provider = service.agent(agentId)?.provider ?? 'scripted';
  const runtime = service.runtimeMcp(provider);
  const retry = usePersistCallback(() => void service.refreshRuntimeMcp(provider));
  return (
    <SettingsSection
      title={t('inheritedMcpProviderTitle', { provider: providers[provider].label })}
      description={t('inheritedMcpDescription')}
    >
      {runtime.status === 'loading' && (
        <div className="flex items-center gap-2 p-4 text-caption" role="status">
          <Spinner size="sm" />
          {t('loading')}
        </div>
      )}
      {runtime.error && (
        <div className="p-4 text-caption text-destructive" role="alert">
          {runtime.error.message}
          <Button variant="link" size="xs" onClick={retry}>
            {t('retry')}
          </Button>
        </div>
      )}
      {runtime.status === 'ready' && !runtime.servers.length && (
        <p className="p-4 text-caption text-muted-foreground">{t('noInheritedMcp')}</p>
      )}
      {runtime.servers.map(({ name }) => (
        <AgentInheritedMcpRow key={name} agentId={agentId} name={name} />
      ))}
    </SettingsSection>
  );
});
