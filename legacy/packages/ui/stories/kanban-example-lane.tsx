import { KanbanSwimlane, KanbanSwimlaneCell, KanbanSwimlaneHeader } from '@batonai/ui/components';
import { memo, type ReactNode } from 'react';
import { KanbanExampleCreate, type TaskDraft } from './kanban-example-create';
import {
  type columns,
  type ExampleTask,
  lanePatch,
  type SwimlaneGrouping,
} from './kanban-example-data';

interface KanbanExampleLaneProps {
  lane: { id: string; label: string };
  columns: typeof columns;
  tasks: readonly ExampleTask[];
  taskOptions: readonly ExampleTask[];
  collapsedColumns: Readonly<Record<string, boolean>>;
  grouping: SwimlaneGrouping;
  last: boolean;
  readOnly: boolean;
  onExpandColumn: (id: string) => void;
  onCreate: (draft: TaskDraft, lane?: string) => void;
  cards: ReadonlyMap<string, ReactNode>;
}

export const KanbanExampleLane = memo(function KanbanExampleLane({
  lane,
  columns,
  tasks,
  taskOptions,
  collapsedColumns,
  grouping,
  last,
  readOnly,
  onExpandColumn,
  onCreate,
  cards,
}: KanbanExampleLaneProps) {
  return (
    <KanbanSwimlane swimlaneId={lane.id} isLast={last}>
      <KanbanSwimlaneHeader title={lane.label} count={tasks.length} className="static" />
      <div className="flex gap-4 px-4 pb-3">
        {columns.map((column) => {
          const items = tasks.filter((task) => task.column === column.id);
          return (
            <KanbanSwimlaneCell
              key={column.id}
              columnId={column.id}
              title={column.label}
              collapsed={collapsedColumns[column.id]}
              onExpandColumn={() => onExpandColumn(column.id)}
              isEmpty={items.length === 0}
              footer={
                readOnly ? undefined : (
                  <div className="flex justify-center">
                    <KanbanExampleCreate
                      column={column}
                      taskOptions={taskOptions}
                      lane={lane.label}
                      defaults={lanePatch(grouping, lane.id)}
                      onCreate={(draft) => onCreate(draft, lane.id)}
                    />
                  </div>
                )
              }
            >
              {items.map(({ id }) => cards.get(id))}
            </KanbanSwimlaneCell>
          );
        })}
      </div>
    </KanbanSwimlane>
  );
});
