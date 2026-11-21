import { usePersistCallback } from '@batonai/ui';
import type { KanbanCardMoveEvent } from '@batonai/ui/components';
import { type Dispatch, type SetStateAction, useRef } from 'react';
import type { TaskDraft } from './kanban-example-create';
import {
  type ExampleTask,
  lanePatch,
  moveTask,
  type SwimlaneGrouping,
} from './kanban-example-data';

function createsCycle(tasks: readonly ExampleTask[], child: string, parent: string | undefined) {
  const visited = new Set([child]);
  let ancestor = parent;
  while (ancestor) {
    if (visited.has(ancestor)) {
      return true;
    }
    visited.add(ancestor);
    const node = tasks.find(({ id }) => id === ancestor);
    ancestor = node?.parent;
  }
  return false;
}

export function useKanbanExampleActions({
  items,
  setItems,
  grouping,
  onAction,
  setFeedback,
}: {
  items: readonly ExampleTask[];
  setItems: Dispatch<SetStateAction<readonly ExampleTask[]>>;
  grouping: SwimlaneGrouping;
  onAction?: (message: string) => void;
  setFeedback: (message: string) => void;
}) {
  const nextId = useRef(127);
  const report = usePersistCallback((message: string) => {
    setFeedback(message);
    onAction?.(message);
  });
  const move = usePersistCallback((event: KanbanCardMoveEvent) => {
    if (grouping === 'parent' && createsCycle(items, event.itemId, event.toSwimlaneId)) {
      return;
    }
    setItems((previous) => moveTask(previous, event, grouping));
    report(`已移动 ${event.itemId}`);
  });
  const add = usePersistCallback((draft: TaskDraft, lane?: string, parent?: string) => {
    const id = `BTN-${nextId.current++}`;
    const updatedAt = Date.now();
    const defaults = lane ? lanePatch(grouping, lane) : {};
    const high = draft.priority === 'high' || draft.priority === 'urgent';
    setItems((previous) => [
      ...previous,
      {
        id,
        ...defaults,
        ...draft,
        updatedAt,
        lane: high ? 'high' : 'normal',
        ...(parent ? { parent } : {}),
      },
    ]);
    report(`已创建 ${id}`);
  });
  const addSubtask = usePersistCallback((title: string, parent: ExampleTask) =>
    add(
      { title, column: parent.column, assignee: parent.assignee, project: parent.project },
      undefined,
      parent.id,
    ),
  );
  const open = usePersistCallback((title: string) => report(`已打开「${title}」`));
  const update = usePersistCallback((id: string, patch: Partial<ExampleTask>) => {
    if (patch.parent && createsCycle(items, id, patch.parent)) {
      report('不能将任务设为自身的父任务或子任务');
      return;
    }
    const updatedAt = Date.now();
    const lane = patch.priority
      ? { lane: patch.priority === 'high' || patch.priority === 'urgent' ? 'high' : 'normal' }
      : {};
    setItems((previous) =>
      previous.map((item) => (item.id === id ? { ...item, ...lane, ...patch, updatedAt } : item)),
    );
    report(`已更新 ${id}`);
  });
  const remove = usePersistCallback((id: string) => {
    setItems((previous) =>
      previous
        .filter((item) => item.id !== id)
        .map((item) => (item.parent === id ? { ...item, parent: undefined } : item)),
    );
    report(`已删除 ${id}`);
  });
  const comment = usePersistCallback((id: string, text: string) => {
    setItems((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, comments: [...(item.comments ?? []), text] } : item,
      ),
    );
    report(`已添加 ${id} 的评论`);
  });
  return { move, add, addSubtask, open, update, remove, comment };
}
