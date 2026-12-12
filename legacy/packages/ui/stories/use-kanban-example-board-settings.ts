import { usePersistCallback } from '@batonai/ui';
import {
  type KanbanColumnMoveEvent,
  type KanbanSwimlaneMoveEvent,
  reorderKanbanIds,
} from '@batonai/ui/components';
import { useMemo, useState } from 'react';
import {
  type CardProperties,
  columns,
  type ExampleTask,
  initialProperties,
  laneOptions,
  type SwimlaneGrouping,
  type TaskOrder,
} from './kanban-example-data';

export function useKanbanExampleBoardSettings(
  items: readonly ExampleTask[],
  initialSwimlanes: boolean,
  initialDetails: boolean,
) {
  const [columnOrder, setColumnOrder] = useState(() => columns.map(({ id }) => id));
  const [laneOrder, setLaneOrder] = useState<Partial<Record<SwimlaneGrouping, readonly string[]>>>(
    {},
  );
  const [swimlanes, setSwimlanes] = useState(initialSwimlanes);
  const [grouping, setGrouping] = useState<SwimlaneGrouping>('priority');
  const [order, setOrder] = useState<TaskOrder>('updated');
  const [ascending, setAscending] = useState(false);
  const [showSubtasks, setShowSubtasks] = useState(true);
  const [hidden, setHidden] = useState<readonly string[]>(['cancelled']);
  const [properties, setProperties] = useState(() => initialProperties(initialDetails));
  const groups = useMemo(() => laneOptions(items, grouping), [items, grouping]);
  const groupOrder = laneOrder[grouping] ?? groups.map(({ id }) => id);
  const moveColumn = usePersistCallback((event: KanbanColumnMoveEvent) => {
    setColumnOrder((previous) =>
      reorderKanbanIds(previous, event.columnId, event.targetColumnId, event.edge),
    );
  });
  const moveLane = usePersistCallback((event: KanbanSwimlaneMoveEvent) => {
    setLaneOrder((previous) => ({
      ...previous,
      [grouping]: reorderKanbanIds(
        groupOrder,
        event.swimlaneId,
        event.targetSwimlaneId,
        event.edge,
      ),
    }));
  });
  const toggleColumn = usePersistCallback((id: string) =>
    setHidden((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    ),
  );
  const toggleProperty = usePersistCallback((id: keyof CardProperties) =>
    setProperties((previous) => ({ ...previous, [id]: !previous[id] })),
  );
  const toggleOrderDirection = usePersistCallback(() => setAscending((previous) => !previous));
  const sortGroups = (ids: readonly string[], groups: typeof columns) => [
    ...ids.flatMap((id) => groups.filter((group) => group.id === id)),
    ...groups.filter(({ id }) => !ids.includes(id)),
  ];
  const visibleColumns = sortGroups(columnOrder, columns).filter(({ id }) => !hidden.includes(id));

  return {
    swimlanes,
    grouping,
    order,
    ascending,
    showSubtasks,
    hidden,
    properties,
    visibleColumns,
    visibleLanes: sortGroups(groupOrder, groups),
    setSwimlanes,
    setGrouping,
    setOrder,
    setShowSubtasks,
    toggleColumn,
    toggleProperty,
    toggleOrderDirection,
    moveColumn,
    moveLane,
  };
}
