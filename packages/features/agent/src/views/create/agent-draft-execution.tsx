import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Button, SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentExecutionField } from '../shared/agent-execution-field';
import { providers } from '../shared/agent-presentation';

interface AgentDraftExecutionProps {
  draftKey: string;
  onChangeProvider: () => void;
}

export const AgentDraftExecution = observer(function AgentDraftExecution({
  draftKey,
  onChangeProvider,
}: AgentDraftExecutionProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const provider = service.draft(draftKey)?.draft.provider;
  const runtime = service.providers.providers.find((runtime) => runtime.provider === provider);
  const providerInfo = provider && providers[provider];
  const Icon = providerInfo?.icon;
  return (
    <SettingsSection
      title={t('executionConfig')}
      headingSize="compact"
      description={t('executionDefaultHint')}
    >
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <span className="text-label font-medium">{t('provider')}</span>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border p-2">
            {Icon && <Icon size={16} />}
            <div className="grid min-w-0 flex-1">
              <span className="truncate text-label font-medium">{providerInfo?.label}</span>
              <span className="truncate text-caption text-muted-foreground">
                {service.providers.hostname} {runtime?.version}
              </span>
            </div>
            <Button variant="ghost" size="xs" onClick={onChangeProvider}>
              {t('change')}
            </Button>
          </div>
        </div>
        <div className="grid content-start gap-3">
          <AgentExecutionField draftKey={draftKey} appearance="create" field="model" />
          <AgentExecutionField draftKey={draftKey} appearance="create" field="reasoningEffort" />
          <AgentExecutionField draftKey={draftKey} appearance="create" field="serviceTier" />
        </div>
      </div>
      <AgentExecutionField draftKey={draftKey} appearance="create" field="permissionMode" />
    </SettingsSection>
  );
});
