import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Switch } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService, type ListDisplay } from '../../agent/agent.interface';
import { type AgentMessageKey, agentMessages } from '../i18n';

const createdAt = 'created_at';
const labelKeys: Record<ListDisplay['agents']['columns'][number], AgentMessageKey> = {
  status: 'status',
  provider: 'provider',
  model: 'model',
  [createdAt]: 'createdAt',
};

interface AgentListDisplayColumnProps {
  column: ListDisplay['agents']['columns'][number];
}

export const AgentListDisplayColumn = observer(function AgentListDisplayColumn({
  column,
}: AgentListDisplayColumnProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const { display } = service.agents;
  const label = t(labelKeys[column]);
  const change = usePersistCallback((checked: boolean) => {
    const columns = checked
      ? [...new Set([...display.columns, column])]
      : display.columns.filter((id) => id !== column);
    service.setListDisplay('agents', { ...display, columns });
  });
  return (
    <div className="flex min-h-7 items-center justify-between gap-2 text-label">
      <span>{label}</span>
      <Switch
        aria-label={t('showColumn', { column: label })}
        checked={display.columns.includes(column)}
        onCheckedChange={change}
      />
    </div>
  );
});
