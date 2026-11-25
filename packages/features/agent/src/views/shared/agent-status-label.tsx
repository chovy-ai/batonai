import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { statuses } from './agent-presentation';

interface AgentStatusLabelProps {
  agentId: string;
}

export const AgentStatusLabel = observer(function AgentStatusLabel({
  agentId,
}: AgentStatusLabelProps) {
  const t = useTranslator(agentMessages);
  const status = useService(IAgentService).agents.statuses.get(agentId);
  if (!status) {
    return '—';
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${statuses[status].dot}`}
      />
      <span className="truncate">{t(statuses[status].labelKey)}</span>
    </span>
  );
});
