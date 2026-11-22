import { useService } from '@batonai/bedrock/di/react';
import { Button, PropertyList, PropertyRow } from '@batonai/ui/components';
import { ChevronRight } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { AgentExecutionField } from '../shared/agent-execution-field';
import { formatAgentDate } from '../shared/agent-presentation';
import { AgentStatusLabel } from '../shared/agent-status-label';

interface AgentPropertyPanelProps {
  agentId: string;
  onSettings: () => void;
}

export const AgentPropertyPanel = observer(function AgentPropertyPanel({
  agentId,
  onSettings,
}: AgentPropertyPanelProps) {
  const agent = useService(IAgentService).agent(agentId);
  return (
    <div className="grid gap-3 p-2.5">
      <PropertyList density="compact" title="属性">
        <PropertyRow
          density="compact"
          label="状态"
          value={<AgentStatusLabel agentId={agentId} />}
        />
        <AgentExecutionField appearance="property" agentId={agentId} field="provider" />
        <AgentExecutionField appearance="property" agentId={agentId} field="model" />
        <AgentExecutionField appearance="property" agentId={agentId} field="reasoningEffort" />
        <AgentExecutionField appearance="property" agentId={agentId} field="serviceTier" />
        <AgentExecutionField appearance="property" agentId={agentId} field="permissionMode" />
        <PropertyRow
          density="compact"
          label="创建时间"
          value={agent ? formatAgentDate(agent.createdAt) : '—'}
        />
      </PropertyList>
      <div className="border-t border-border pt-2">
        <Button variant="ghost" size="xs" onClick={onSettings}>
          全部设置
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
});
