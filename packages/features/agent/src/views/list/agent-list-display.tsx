import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Popover, Select, Switch, Tooltip } from '@batonai/ui/components';
import { ArrowDown, ArrowUp, SlidersHorizontal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { AgentListDisplayColumn } from './agent-list-display-column';

const sortOptions = [
  { value: 'created_at', label: '创建时间' },
  { value: 'name', label: '名称' },
];
const columns = ['status', 'provider', 'model', 'created_at'] as const;

export const AgentListDisplay = observer(function AgentListDisplay() {
  const service = useService(IAgentService);
  const { display } = service.agents;
  const descending = display.sort.direction === 'desc';
  const sortBy = usePersistCallback((field: string) => {
    if (field === 'name' || field === 'created_at') {
      service.setListDisplay('agents', { ...display, sort: { ...display.sort, field } });
    }
  });
  const reverse = usePersistCallback(() => {
    service.setListDisplay('agents', {
      ...display,
      sort: { ...display.sort, direction: descending ? 'asc' : 'desc' },
    });
  });
  return (
    <Popover
      label="显示设置"
      align="end"
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label="显示设置">
          <SlidersHorizontal />
        </Button>
      }
    >
      <div className="grid w-52 gap-3">
        <div className="grid gap-2">
          <p className="text-caption font-medium text-muted-foreground">排序</p>
          <div className="flex items-center gap-2">
            <Select
              aria-label="排序字段"
              size="sm"
              options={sortOptions}
              value={display.sort.field}
              onValueChange={sortBy}
            />
            <Tooltip content={descending ? '切换为升序' : '切换为降序'}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={descending ? '切换为升序' : '切换为降序'}
                onClick={reverse}
              >
                {descending ? <ArrowDown /> : <ArrowUp />}
              </Button>
            </Tooltip>
          </div>
        </div>
        <div className="grid gap-2 border-t border-border pt-3">
          <p className="text-caption font-medium text-muted-foreground">显示列</p>
          <div className="flex min-h-7 items-center justify-between gap-2 text-label">
            <span>智能体</span>
            <Switch aria-label="显示智能体" checked disabled />
          </div>
          {columns.map((column) => (
            <AgentListDisplayColumn key={column} column={column} />
          ))}
        </div>
      </div>
    </Popover>
  );
});
