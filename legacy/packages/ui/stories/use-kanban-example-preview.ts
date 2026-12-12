import { usePersistCallback } from '@batonai/ui';
import { useEffect, useRef, useState } from 'react';
import { type ExampleTask, laneFor, type SwimlaneGrouping } from './kanban-example-data';

const verticalKeys: Record<string, 'next' | 'previous' | undefined> = {
  j: 'next',
  arrowdown: 'next',
  k: 'previous',
  arrowup: 'previous',
};
const horizontalKeys: Record<string, -1 | 1 | undefined> = {
  h: -1,
  arrowleft: -1,
  l: 1,
  arrowright: 1,
};

function isTyping(event: KeyboardEvent) {
  return (
    event.target instanceof Element &&
    event.target.closest(
      'input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"]',
    )
  );
}

export function useKanbanExamplePreview({
  tasks,
  swimlanes,
  grouping,
  columns,
  collapsed,
}: {
  tasks: readonly ExampleTask[];
  swimlanes: boolean;
  grouping: SwimlaneGrouping;
  columns: readonly { id: string }[];
  collapsed: Readonly<Record<string, boolean>>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [id, setId] = useState<string>();
  const trigger = useRef<HTMLElement | null>(null);
  const active = tasks.find(
    (task) =>
      task.id === id && !collapsed[task.column] && columns.some((col) => col.id === task.column),
  );
  const siblings = active
    ? tasks.filter(
        (task) =>
          task.column === active.column &&
          (!swimlanes || laneFor(task, grouping) === laneFor(active, grouping)),
      )
    : [];
  const index = siblings.findIndex((task) => task.id === active?.id);
  const close = usePersistCallback(() => {
    setId(undefined);
    if (trigger.current?.isConnected) {
      trigger.current.focus({ preventScroll: true });
    }
  });
  const toggle = usePersistCallback((nextId: string) => {
    if (id === nextId) {
      close();
    } else {
      trigger.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setId(nextId);
    }
  });
  const navigate = usePersistCallback((direction: 'previous' | 'next') => {
    const next = siblings[index + (direction === 'previous' ? -1 : 1)];
    if (next) {
      setId(next.id);
    }
  });

  const navigateColumn = usePersistCallback((step: -1 | 1) => {
    if (!active) {
      return;
    }
    const visibleColumns = columns.filter((column) => !collapsed[column.id]);
    const columnIndex = visibleColumns.findIndex(({ id }) => id === active.column);
    const column = visibleColumns[columnIndex + step];
    if (!column) {
      return;
    }
    const next = tasks.filter(
      (task) =>
        task.column === column.id &&
        (!swimlanes || laneFor(task, grouping) === laneFor(active, grouping)),
    );
    const destination = next[Math.min(index, next.length - 1)];
    if (destination) {
      setId(destination.id);
    }
  });
  const handleKey = usePersistCallback((event: KeyboardEvent) => {
    if (
      !active ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      isTyping(event)
    ) {
      return;
    }
    const key = event.key.toLowerCase();
    const vertical = verticalKeys[key];
    const horizontal = horizontalKeys[key];
    if (key === 'escape') {
      event.preventDefault();
      close();
    } else if (vertical) {
      event.preventDefault();
      navigate(vertical);
    } else if (horizontal) {
      event.preventDefault();
      navigateColumn(horizontal);
    }
  });
  useEffect(() => {
    const element = root.current;
    if (!element) {
      return;
    }
    element.addEventListener('keydown', handleKey);
    return () => element.removeEventListener('keydown', handleKey);
  }, []);

  return { active, siblings, index, close, toggle, navigate, root };
}
