import { usePersistCallback } from '@batonai/ui';
import { useId, useState } from 'react';
import { type ExampleTask, orderedTasks, type TaskOrder } from './kanban-example-data';

export function useKanbanExampleSearch(
  items: readonly ExampleTask[],
  columns: readonly { id: string }[],
  showSubtasks: boolean,
  order: TaskOrder,
  ascending: boolean,
) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const compactSearchId = useId();
  const clear = usePersistCallback(() => {
    setQuery('');
    const input = document.getElementById(searchId);
    const control = input?.getClientRects().length
      ? input
      : document.getElementById(compactSearchId);
    control?.focus({ preventScroll: true });
  });

  const search = query.trim().toLowerCase();
  const tasks = orderedTasks(
    items.filter(
      ({ id, title, parent }) =>
        (showSubtasks || !parent) && `${id} ${title}`.toLowerCase().includes(search),
    ),
    order,
    ascending,
  );
  const noResults =
    search.length > 0 &&
    columns.length > 0 &&
    !tasks.some(({ column }) => columns.some(({ id }) => id === column));

  return { query, setQuery, searchId, compactSearchId, tasks, noResults, clear };
}
