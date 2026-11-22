import { useService } from '@batonai/bedrock/di/react';
import { Button, SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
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
  const service = useService(IAgentService);
  const provider = service.draft(draftKey)?.draft.provider;
  const runtime = service.providers.providers.find((runtime) => runtime.provider === provider);
  const providerInfo = provider && providers[provider];
  const Icon = providerInfo?.icon;
  return (
    <SettingsSection
      title="执行配置"
      headingSize="compact"
      description="未指定的选项沿用 Provider 的默认值。"
    >
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <span className="text-label font-medium">Provider</span>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border p-2">
            {Icon && <Icon size={16} />}
            <div className="grid min-w-0 flex-1">
              <span className="truncate text-label font-medium">{providerInfo?.label}</span>
              <span className="truncate text-caption text-muted-foreground">
                {service.providers.hostname} {runtime?.version}
              </span>
            </div>
            <Button variant="ghost" size="xs" onClick={onChangeProvider}>
              更换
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
