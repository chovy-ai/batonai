import { SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { AgentExecutionField } from './agent-execution-field';

interface AgentExecutionProps {
  agentId: string;
}

export const AgentExecution = observer(function AgentExecution({ agentId }: AgentExecutionProps) {
  return (
    <SettingsSection title="执行配置" headingSize="compact">
      <AgentExecutionField agentId={agentId} appearance="settings" field="provider" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="model" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="reasoningEffort" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="serviceTier" />
      <AgentExecutionField agentId={agentId} appearance="settings" field="permissionMode" />
    </SettingsSection>
  );
});
