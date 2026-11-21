import {
  Button,
  DropdownMenu,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnHeader,
} from '@batonai/ui/components';
import { Circle, CircleCheck, CircleDashed, CircleDot, CircleX, Ellipsis } from '@batonai/ui/icons';
import { memo, type ReactNode } from 'react';
import { KanbanExampleCreate, type TaskDraft } from './kanban-example-create';
import type { ExampleTask } from './kanban-example-data';

const status = {
  backlog: { Icon: CircleDashed, color: 'text-muted-foreground' },
  planned: { Icon: Circle, color: 'text-muted-foreground' },
  doing: { Icon: CircleDot, color: 'text-kanban-priority-normal' },
  review: { Icon: CircleCheck, color: 'text-success-foreground' },
  blocked: { Icon: CircleDot, color: 'text-destructive' },
  done: { Icon: CircleCheck, color: 'text-success-foreground' },
  cancelled: { Icon: CircleX, color: 'text-muted-foreground' },
};

interface KanbanExampleColumnProps {
  column: { id: string; label: string };
  count: number;
  collapsed: boolean;
  headerOnly: boolean;
  readOnly: boolean;
  taskOptions: readonly ExampleTask[];
  children?: ReactNode;
  onCollapsedChange: (collapsed: boolean) => void;
  onHide: () => void;
  onCreate: (draft: TaskDraft) => void;
}

export const KanbanExampleColumn = memo(function KanbanExampleColumn({
  column,
  count,
  collapsed,
  headerOnly,
  readOnly,
  taskOptions,
  children,
  onCollapsedChange,
  onHide,
  onCreate,
}: KanbanExampleColumnProps) {
  const { Icon, color } = status[column.id as keyof typeof status] ?? status.planned;

  return (
    <KanbanColumn
      columnId={column.id}
      title={column.label}
      count={count}
      role="group"
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
    >
      <KanbanColumnHeader
        title={column.label}
        icon={<Icon className={`size-3 ${color}`} aria-hidden="true" />}
        collapsible={false}
        actions={
          <>
            <DropdownMenu
              align="end"
              width="compact"
              items={[{ id: 'hide', label: '隐藏列', onSelect: onHide }]}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label={`列操作（${column.label}）`}>
                  <Ellipsis aria-hidden="true" className="text-muted-foreground" />
                </Button>
              }
            />
            {!readOnly && !headerOnly && (
              <KanbanExampleCreate column={column} onCreate={onCreate} taskOptions={taskOptions} />
            )}
          </>
        }
      />
      {!headerOnly && (
        <KanbanColumnContent isEmpty={count === 0} emptyMessage="无任务">
          {children}
        </KanbanColumnContent>
      )}
    </KanbanColumn>
  );
});
