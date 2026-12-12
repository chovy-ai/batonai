import { usePersistCallback } from '@batonai/ui';
import {
  KanbanBoard,
  type KanbanCardMoveEvent,
  type KanbanColumnMoveEvent,
  type KanbanSwimlaneMoveEvent,
} from '@batonai/ui/components';
import { memo, useMemo, useState } from 'react';
import { KanbanExampleCard } from './kanban-example-card';
import { KanbanExampleColumn } from './kanban-example-column';
import type { TaskDraft } from './kanban-example-create';
import {
  type CardProperties,
  type columns,
  type ExampleTask,
  laneFor,
  type SwimlaneGrouping,
} from './kanban-example-data';
import { KanbanExampleLane } from './kanban-example-lane';
import { KanbanExamplePreview } from './kanban-example-preview';
import { useKanbanExamplePreview } from './use-kanban-example-preview';

interface KanbanExampleBoardProps {
  label: string;
  columnsInView: typeof columns;
  lanesInView: typeof columns;
  tasks: readonly ExampleTask[];
  allTasks: readonly ExampleTask[];
  swimlanes: boolean;
  grouping: SwimlaneGrouping;
  properties: CardProperties;
  readOnly: boolean;
  ordered: boolean;
  onCardMove: (event: KanbanCardMoveEvent) => void;
  onColumnMove: (event: KanbanColumnMoveEvent) => void;
  onSwimlaneMove: (event: KanbanSwimlaneMoveEvent) => void;
  onCreate: (draft: TaskDraft, lane?: string) => void;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: Partial<ExampleTask>) => void;
  onAddSubtask: (title: string, parent: ExampleTask) => void;
  onDelete: (id: string) => void;
  onComment: (id: string, text: string) => void;
  onHideColumn: (id: string) => void;
}

export const KanbanExampleBoard = memo(function KanbanExampleBoard({
  label,
  columnsInView,
  lanesInView,
  tasks,
  allTasks,
  swimlanes,
  grouping,
  properties,
  readOnly,
  ordered,
  onCardMove,
  onColumnMove,
  onSwimlaneMove,
  onCreate,
  onOpen,
  onUpdate,
  onAddSubtask,
  onDelete,
  onComment,
  onHideColumn,
}: KanbanExampleBoardProps) {
  const [collapsedColumns, setCollapsedColumns] = useState<Record<string, boolean>>({});
  const { active, siblings, index, close, toggle, navigate, root } = useKanbanExamplePreview({
    tasks,
    swimlanes,
    grouping,
    columns: columnsInView,
    collapsed: collapsedColumns,
  });
  const setColumn = usePersistCallback((id: string, collapsed: boolean) =>
    setCollapsedColumns((previous) => ({ ...previous, [id]: collapsed })),
  );
  const expandColumn = usePersistCallback((id: string) => setColumn(id, false));
  const cards = useMemo(
    () =>
      new Map(
        tasks.map((task) => [
          task.id,
          <KanbanExampleCard
            key={task.id}
            task={task}
            taskOptions={allTasks}
            properties={properties}
            active={active?.id === task.id}
            readOnly={readOnly}
            onOpen={onOpen}
            onPreview={toggle}
            onUpdate={onUpdate}
            onAddSubtask={onAddSubtask}
            onDelete={onDelete}
          />,
        ]),
      ),
    [
      active?.id,
      allTasks,
      properties,
      readOnly,
      onOpen,
      toggle,
      onUpdate,
      onAddSubtask,
      onDelete,
      tasks,
    ],
  );
  const headers = columnsInView.map((column) => {
    const items = tasks.filter((task) => task.column === column.id);
    return (
      <KanbanExampleColumn
        key={column.id}
        column={column}
        count={items.length}
        collapsed={collapsedColumns[column.id] ?? false}
        headerOnly={swimlanes}
        readOnly={readOnly}
        onCollapsedChange={(collapsed) => {
          if (collapsed && active?.column === column.id) {
            close();
          }
          setColumn(column.id, collapsed);
        }}
        onHide={() => {
          if (active?.column === column.id) {
            close();
          }
          onHideColumn(column.id);
        }}
        onCreate={onCreate}
        taskOptions={allTasks}
      >
        {!swimlanes && items.map(({ id }) => cards.get(id))}
      </KanbanExampleColumn>
    );
  });

  return (
    <div className="relative size-full min-h-0 min-w-0 overflow-hidden" ref={root}>
      <KanbanBoard
        aria-label={label}
        role="region"
        tabIndex={0}
        layout={swimlanes ? 'swimlanes' : 'columns'}
        dragDisabled={readOnly}
        cardSortingDisabled={ordered}
        onCardMove={onCardMove}
        onColumnMove={onColumnMove}
        onSwimlaneMove={onSwimlaneMove}
      >
        {swimlanes ? (
          <>
            <div className="sticky top-0 z-20 mb-3 flex h-11 w-max min-w-full shrink-0 gap-4 bg-kanban px-4">
              {headers}
            </div>
            {lanesInView.map((lane, laneIndex) => (
              <KanbanExampleLane
                key={lane.id}
                lane={lane}
                columns={columnsInView}
                tasks={tasks.filter((task) => laneFor(task, grouping) === lane.id)}
                taskOptions={allTasks}
                collapsedColumns={collapsedColumns}
                grouping={grouping}
                last={laneIndex === lanesInView.length - 1}
                readOnly={readOnly}
                onExpandColumn={expandColumn}
                onCreate={onCreate}
                cards={cards}
              />
            ))}
          </>
        ) : (
          headers
        )}
      </KanbanBoard>
      {active && (
        <KanbanExamplePreview
          key={active.id}
          task={active}
          subtasks={allTasks.filter(({ parent }) => parent === active.id)}
          position={index + 1}
          total={siblings.length}
          readOnly={readOnly}
          onClose={close}
          onNavigate={navigate}
          onOpen={onOpen}
          onComment={onComment}
          onAddSubtask={onAddSubtask}
          onUpdate={onUpdate}
        />
      )}
    </div>
  );
});
