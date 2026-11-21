import { usePersistCallback } from '@batonai/ui';
import type { TabBarTab } from '@batonai/ui/components';
import { useMemo, useState } from 'react';
import type { ExampleTask } from './kanban-example-data';

const boardTab = { id: 'board', title: '看板', closable: false };

export function useKanbanExampleTabs(items: readonly ExampleTask[], initialTaskId?: string) {
  const [activeId, setActiveId] = useState(initialTaskId ?? boardTab.id);
  const [opened, setOpened] = useState(initialTaskId ? [initialTaskId] : []);
  const tabs = useMemo<readonly TabBarTab[]>(
    () => [
      boardTab,
      ...opened.map((id) => ({
        id,
        title: items.find((task) => task.id === id)?.title ?? id,
        status: items.find((task) => task.id === id)?.activity,
      })),
    ],
    [items, opened],
  );
  const open = usePersistCallback((id: string) => {
    setOpened((previous) => (previous.includes(id) ? previous : [...previous, id]));
    setActiveId(id);
  });
  const back = usePersistCallback(() => setActiveId(boardTab.id));
  const close = usePersistCallback((id: string) => {
    if (id === boardTab.id) {
      return;
    }
    setOpened((previous) => previous.filter((tab) => tab !== id));
    if (activeId === id) {
      back();
    }
  });
  const closeOthers = usePersistCallback((id: string) => {
    setOpened(id === boardTab.id ? [] : [id]);
    setActiveId(id);
  });
  const isBoardActive = activeId === boardTab.id;
  const detailId = isBoardActive ? opened.at(-1) : activeId;
  return {
    tabs,
    activeId,
    isBoardActive,
    detailId,
    open,
    back,
    close,
    closeOthers,
    select: setActiveId,
  };
}
