import { usePersistCallback } from '@batonai/ui';
import { Button, EmptyState, PageHeader, TabBar } from '@batonai/ui/components';
import { LayoutGrid } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import { KanbanExampleBoard } from './kanban-example-board';
import { type ExampleTask, exampleTasks, orderedTasks } from './kanban-example-data';
import { KanbanExampleDetail } from './kanban-example-detail';
import { KanbanExampleDisplay } from './kanban-example-display';
import { KanbanExampleSearch } from './kanban-example-search';
import { useKanbanExampleActions } from './use-kanban-example-actions';
import { useKanbanExampleBoardSettings } from './use-kanban-example-board-settings';
import { useKanbanExampleTabs } from './use-kanban-example-tabs';

interface KanbanExampleProps {
  initialSwimlanes?: boolean;
  initialTaskId?: string;
  initialTasks?: readonly ExampleTask[];
  initialDetails?: boolean;
  boardLabel?: string;
  readOnly?: boolean;
  onAction?: (message: string) => void;
}

export const KanbanExample = memo(function KanbanExample({
  initialSwimlanes = false,
  initialTaskId,
  initialTasks = exampleTasks,
  initialDetails = false,
  boardLabel = '任务看板',
  readOnly = false,
  onAction,
}: KanbanExampleProps) {
  const [items, setItems] = useState(initialTasks);
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const tabs = useKanbanExampleTabs(items, initialTaskId);
  const {
    swimlanes,
    grouping,
    order,
    ascending,
    showSubtasks,
    hidden,
    properties,
    visibleColumns,
    visibleLanes,
    setSwimlanes,
    setGrouping,
    setOrder,
    setShowSubtasks,
    toggleColumn,
    toggleProperty,
    toggleOrderDirection,
    moveColumn,
    moveLane,
  } = useKanbanExampleBoardSettings(items, initialSwimlanes, initialDetails);

  const actions = useKanbanExampleActions({
    items,
    setItems,
    grouping,
    onAction,
    setFeedback,
  });
  const { move, add, addSubtask, open, update, remove, comment } = actions;
  const openTask = usePersistCallback((id: string) => {
    const task = items.find((entry) => entry.id === id);
    if (task) {
      tabs.open(id);
      open(task.title);
    }
  });
  const deleteTask = usePersistCallback((id: string) => {
    remove(id);
    tabs.close(id);
  });
  const activeTask = items.find(({ id }) => id === tabs.detailId);
  const clearSearch = usePersistCallback(() => setQuery(''));
  const search = query.trim().toLowerCase();
  const visible = orderedTasks(
    items.filter(
      (item) =>
        (showSubtasks || !item.parent) && `${item.id} ${item.title}`.toLowerCase().includes(search),
    ),
    order,
    ascending,
  );
  return (
    <div className="min-w-0 space-y-3">
      {tabs.tabs.length > 1 && (
        <div className="h-10 border-b border-border bg-background">
          <TabBar
            tabs={tabs.tabs}
            activeId={tabs.activeId}
            onSelect={tabs.select}
            onClose={tabs.close}
            onCloseOthers={tabs.closeOthers}
          />
        </div>
      )}
      <div hidden={!tabs.isBoardActive}>
        <PageHeader
          title="任务"
          icon={<LayoutGrid aria-hidden="true" />}
          filters={<KanbanExampleSearch value={query} onChange={setQuery} />}
          actions={
            <>
              <KanbanExampleSearch compact value={query} onChange={setQuery} />
              <KanbanExampleDisplay
                swimlanes={swimlanes}
                grouping={grouping}
                order={order}
                ascending={ascending}
                showSubtasks={showSubtasks}
                hidden={hidden}
                visibleProperties={properties}
                onLayoutChange={setSwimlanes}
                onGroupingChange={setGrouping}
                onOrderChange={setOrder}
                onOrderDirectionChange={toggleOrderDirection}
                onSubtasksChange={setShowSubtasks}
                onToggleColumn={toggleColumn}
                onToggleProperty={toggleProperty}
              />
            </>
          }
        />
        {search && visible.length === 0 ? (
          <EmptyState
            kind="no-results"
            title="没有匹配的任务"
            action={
              <Button variant="outline" size="sm" onClick={clearSearch}>
                清除筛选
              </Button>
            }
          />
        ) : (
          <div className="h-[min(50.75rem,calc(100dvh-5.5rem))] min-h-72">
            {visibleColumns.length === 0 ? (
              <EmptyState title="所有列已隐藏" />
            ) : (
              <KanbanExampleBoard
                label={boardLabel}
                columnsInView={visibleColumns}
                lanesInView={visibleLanes}
                tasks={visible}
                allTasks={items}
                swimlanes={swimlanes}
                grouping={grouping}
                ordered={order !== 'manual'}
                properties={
                  swimlanes && grouping === 'assignee'
                    ? { ...properties, assignee: false }
                    : properties
                }
                readOnly={readOnly}
                onCardMove={move}
                onColumnMove={moveColumn}
                onSwimlaneMove={moveLane}
                onCreate={add}
                onOpen={openTask}
                onUpdate={update}
                onAddSubtask={addSubtask}
                onDelete={deleteTask}
                onComment={comment}
                onHideColumn={toggleColumn}
              />
            )}
          </div>
        )}
      </div>
      {tabs.detailId && (
        <div hidden={tabs.isBoardActive}>
          <div className="h-[min(50.75rem,calc(100dvh-5.5rem))] min-h-72">
            <KanbanExampleDetail
              id={tabs.detailId}
              task={activeTask}
              tasks={items}
              readOnly={readOnly}
              onBack={tabs.back}
              onOpen={openTask}
              onCreate={add}
              onChange={update}
              onComment={comment}
              onDelete={deleteTask}
              onAddSubtask={addSubtask}
            />
          </div>
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {feedback}
      </p>
    </div>
  );
});
