import { useTranslator } from '@batonai/ui';
import { SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { agentMessages } from '../i18n';
import { AgentExecutionField } from './agent-execution-field';

interface AgentExecutionProps {
  agentId: string;
}

export const AgentExecution = observer(function AgentExecution({ agentId }: AgentExecutionProps) {
  const t = useTranslator(agentMessages);
  return (
    <SettingsSection
      title={t('executionConfig')}
      headingSize="compact"
      hint={t('executionDefaultsHint')}
    >
      <AgentExecutionField agentId={agentId} appearance="settings" field="provider" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="model" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="reasoningEffort" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="serviceTier" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="permissionMode" />
    </SettingsSection>
  );
});
