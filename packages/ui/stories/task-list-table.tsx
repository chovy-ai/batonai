import {
  Avatar,
  Button,
  Checkbox,
  ContextMenu,
  DropdownMenu,
  HoverCard,
  type MenuEntry,
  RunStatus,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TableRowActions,
  type TableSortDirection,
} from '@batonai/ui/components';
import { Ellipsis } from '@batonai/ui/icons';

export interface Task {
  id: number;
  title: string;
  assignee?: string;
  done: boolean;
}

export type TaskSortColumn = 'title' | 'done';

export interface TaskSortState {
  column: TaskSortColumn;
  direction: Exclude<TableSortDirection, 'none'>;
}

interface TaskListTableProps {
  tasks: readonly Task[];
  showAssignee: boolean;
  selected: ReadonlySet<number>;
  sort?: TaskSortState;
  onSortChange?: (column: TaskSortColumn) => void;
  onSelectVisible: (checked: boolean) => void;
  onSelectTask: (id: number, checked: boolean) => void;
  onSetDone: (id: number, done: boolean) => void;
}

export function TaskListTable({
  tasks,
  showAssignee,
  selected,
  sort,
  onSortChange,
  onSelectVisible,
  onSelectTask,
  onSetDone,
}: TaskListTableProps) {
  const visibleSelection = tasks.filter(({ id }) => selected.has(id)).length;
  const allChecked = visibleSelection === tasks.length;
  const sortFor = (column: TaskSortColumn): TableSortDirection =>
    sort?.column === column ? sort.direction : 'none';

  return (
    <Table aria-label="任务列表">
      <thead>
        <TableRow>
          <TableHead>
            <Checkbox
              aria-label="选择所有可见任务"
              checked={allChecked || (visibleSelection > 0 ? 'indeterminate' : false)}
              onCheckedChange={(checked) => onSelectVisible(checked === true)}
            />
          </TableHead>
          <TableHead
            sort={onSortChange ? sortFor('title') : undefined}
            onSort={onSortChange ? () => onSortChange('title') : undefined}
          >
            任务
          </TableHead>
          {showAssignee && <TableHead priority="secondary">负责人</TableHead>}
          <TableHead
            sort={onSortChange ? sortFor('done') : undefined}
            onSort={onSortChange ? () => onSortChange('done') : undefined}
          >
            状态
          </TableHead>
          <TableHead>
            <span className="sr-only">操作</span>
          </TableHead>
        </TableRow>
      </thead>
      <tbody>
        {tasks.map(({ id, title, assignee, done }) => {
          const isSelected = selected.has(id);
          const items: readonly MenuEntry[] = [
            {
              id: 'status',
              label: done ? '重新打开' : '标记完成',
              onSelect: () => onSetDone(id, !done),
            },
          ];
          return (
            <ContextMenu key={id} items={items}>
              <TableRow selected={isSelected}>
                <TableCell>
                  <TableRowActions align="start" visible={isSelected}>
                    <Checkbox
                      aria-label={`选择${title}`}
                      checked={isSelected}
                      onCheckedChange={(checked) => onSelectTask(id, checked === true)}
                    />
                  </TableRowActions>
                </TableCell>
                <TableCell>
                  <div className="w-full min-w-20 wrap-anywhere">{title}</div>
                </TableCell>
                {showAssignee && (
                  <TableCell priority="secondary">
                    {assignee ? (
                      <HoverCard
                        label="负责人信息"
                        trigger={
                          <Button variant="ghost" size="sm">
                            <Avatar name={assignee} size="sm" decorative />
                            {assignee}
                          </Button>
                        }
                      >
                        <p className="font-medium">{assignee}</p>
                        <p className="text-caption text-muted-foreground">工作区成员</p>
                      </HoverCard>
                    ) : (
                      <span className="whitespace-nowrap text-muted-foreground">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">未分配</span>
                      </span>
                    )}
                  </TableCell>
                )}
                <TableCell>
                  <RunStatus status={done ? 'completed' : 'queued'} />
                </TableCell>
                <TableCell>
                  <TableRowActions>
                    <DropdownMenu
                      items={items}
                      align="end"
                      trigger={
                        <Button size="icon-sm" variant="ghost" aria-label={`${title}的操作`}>
                          <Ellipsis aria-hidden="true" />
                        </Button>
                      }
                    />
                  </TableRowActions>
                </TableCell>
              </TableRow>
            </ContextMenu>
          );
        })}
      </tbody>
    </Table>
  );
}
