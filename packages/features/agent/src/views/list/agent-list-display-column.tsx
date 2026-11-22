import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Switch } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService, type ListDisplay } from '../../agent/agent.interface';

const createdAt = 'created_at';
const labels = { status: '状态', provider: 'Provider', model: '模型', [createdAt]: '创建时间' };

interface AgentListDisplayColumnProps {
  column: ListDisplay['agents']['columns'][number];
}

export const AgentListDisplayColumn = observer(function AgentListDisplayColumn({
  column,
}: AgentListDisplayColumnProps) {
  const service = useService(IAgentService);
  const { display } = service.agents;
  const change = usePersistCallback((checked: boolean) => {
    const columns = checked
      ? [...new Set([...display.columns, column])]
      : display.columns.filter((id) => id !== column);
    service.setListDisplay('agents', { ...display, columns });
  });
  return (
    <div className="flex min-h-7 items-center justify-between gap-2 text-label">
      <span>{labels[column]}</span>
      <Switch
        aria-label={`显示${labels[column]}`}
        checked={display.columns.includes(column)}
        onCheckedChange={change}
      />
    </div>
  );
});
