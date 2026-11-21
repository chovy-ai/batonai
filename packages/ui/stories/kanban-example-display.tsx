import { Button, DropdownMenu, Popover, Switch } from '@batonai/ui/components';
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  LayoutGrid,
  ListChecks,
  RectangleHorizontal,
  SlidersHorizontal,
  Table2,
} from '@batonai/ui/icons';
import { memo, useId } from 'react';
import {
  type CardProperties,
  columns,
  properties,
  type SwimlaneGrouping,
  type TaskOrder,
} from './kanban-example-data';

interface KanbanExampleDisplayProps {
  swimlanes: boolean;
  grouping: SwimlaneGrouping;
  order: TaskOrder;
  ascending: boolean;
  showSubtasks: boolean;
  hidden: readonly string[];
  visibleProperties: CardProperties;
  onLayoutChange: (swimlanes: boolean) => void;
  onGroupingChange: (grouping: SwimlaneGrouping) => void;
  onOrderChange: (order: TaskOrder) => void;
  onOrderDirectionChange: () => void;
  onSubtasksChange: (show: boolean) => void;
  onToggleColumn: (id: string) => void;
  onToggleProperty: (id: keyof CardProperties) => void;
}
const groups = { assignee: '负责人', project: '项目', parent: '父任务', priority: '优先级' };
const orders = {
  updated: '更新时间',
  manual: '手动排序',
  priority: '优先级',
  due: '截止日期',
  title: '任务标题',
};
const layouts = [
  { label: '看板', Icon: LayoutGrid, swimlanes: false },
  { label: '列表', Icon: ListChecks, swimlanes: false, disabled: true },
  { label: '表格', Icon: Table2, swimlanes: false, disabled: true },
  { label: '泳道', Icon: RectangleHorizontal, swimlanes: true },
];
export const KanbanExampleDisplay = memo(function KanbanExampleDisplay({
  swimlanes,
  grouping,
  order,
  ascending,
  showSubtasks,
  hidden,
  visibleProperties,
  onLayoutChange,
  onGroupingChange,
  onOrderChange,
  onOrderDirectionChange,
  onSubtasksChange,
  onToggleColumn,
  onToggleProperty,
}: KanbanExampleDisplayProps) {
  const subtasksId = useId();
  return (
    <Popover
      label="显示设置"
      align="end"
      padding="none"
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label="显示设置">
          <SlidersHorizontal aria-hidden="true" />
        </Button>
      }
    >
      <div className="w-[min(350px,calc(100vw-24px))] font-kanban text-caption">
        <div className="p-2">
          <fieldset
            aria-label="布局"
            className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1 [&>button]:h-11 [&>button]:flex-col [&>button]:gap-1"
          >
            {layouts.map(({ label, Icon, swimlanes: value, disabled }) => (
              <Button
                key={label}
                size="xs"
                disabled={disabled}
                variant={!disabled && value === swimlanes ? 'selected' : 'ghost'}
                aria-pressed={!disabled && value === swimlanes}
                onClick={() => onLayoutChange(value)}
              >
                <Icon aria-hidden="true" />
                {label}
              </Button>
            ))}
          </fieldset>
          <div className="mt-4 grid gap-3 [&_[data-slot=button][aria-haspopup=menu]]:h-7 [&_[data-slot=button][aria-haspopup=menu]]:w-36 [&_[data-slot=button][aria-haspopup=menu]]:justify-between">
            <div className="flex items-center justify-between px-1">
              <span>分组</span>
              <DropdownMenu
                items={(Object.keys(groups) as SwimlaneGrouping[]).map((id) => ({
                  id,
                  type: 'checkbox',
                  label: groups[id],
                  checked: grouping === id,
                  onCheckedChange: () => onGroupingChange(id),
                }))}
                align="end"
                trigger={
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={!swimlanes}
                    aria-label={`泳道分组，${swimlanes ? groups[grouping] : '状态'}`}
                  >
                    {swimlanes ? groups[grouping] : '状态'}
                    <ChevronsUpDown aria-hidden="true" />
                  </Button>
                }
              />
            </div>
            <div className="flex items-center justify-between px-1">
              <span>排序</span>
              <div className="flex items-center gap-1">
                <Button
                  size="icon-xs"
                  variant="outline"
                  aria-label={ascending ? '改为降序' : '改为升序'}
                  disabled={order === 'manual'}
                  onClick={onOrderDirectionChange}
                >
                  {ascending ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
                </Button>
                <DropdownMenu
                  items={(Object.keys(orders) as TaskOrder[]).map((id) => ({
                    id,
                    type: 'checkbox',
                    label: orders[id],
                    checked: order === id,
                    onCheckedChange: () => onOrderChange(id),
                  }))}
                  align="end"
                  trigger={
                    <Button size="xs" variant="outline" aria-label={`卡片排序，${orders[order]}`}>
                      {orders[order]}
                      <ChevronsUpDown aria-hidden="true" />
                    </Button>
                  }
                />
              </div>
            </div>
            <label htmlFor={subtasksId} className="flex min-h-6 items-center justify-between px-1">
              显示子任务
              <Switch
                size="compact"
                id={subtasksId}
                checked={showSubtasks}
                onCheckedChange={onSubtasksChange}
              />
            </label>
          </div>
        </div>
        <div className="grid gap-4 border-t border-border px-3 py-4">
          <p className="font-medium">看板选项</p>
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="mb-1.5 text-muted-foreground">列</legend>
            {columns.map(({ id, label }) => (
              <Button
                key={id}
                size="xs"
                variant={hidden.includes(id) ? 'outline' : 'selected'}
                aria-pressed={!hidden.includes(id)}
                aria-label={`显示列：${label}`}
                onClick={() => onToggleColumn(id)}
              >
                {label}
              </Button>
            ))}
          </fieldset>
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="mb-1.5 text-muted-foreground">卡片属性</legend>
            {(Object.keys(properties) as (keyof CardProperties)[]).map((id) => (
              <Button
                key={id}
                size="xs"
                variant={visibleProperties[id] ? 'selected' : 'outline'}
                aria-pressed={visibleProperties[id]}
                onClick={() => onToggleProperty(id)}
              >
                {properties[id]}
              </Button>
            ))}
          </fieldset>
        </div>
      </div>
    </Popover>
  );
});
