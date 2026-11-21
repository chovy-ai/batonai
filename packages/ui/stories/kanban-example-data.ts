import {
  type KanbanCardMoveEvent,
  type RunStatusValue,
  reorderKanbanIds,
} from '@batonai/ui/components';
import type { KanbanPriority } from '@batonai/ui/icons';

export const priorities = [
  { id: 'none', label: '无优先级' },
  { id: 'urgent', label: '紧急' },
  { id: 'high', label: '高' },
  { id: 'medium', label: '中' },
  { id: 'low', label: '低' },
] as const;

export type TaskPriority = Exclude<KanbanPriority, 'normal'>;
export type TaskOrder = 'updated' | 'manual' | 'priority' | 'due' | 'title';
export type SwimlaneGrouping = 'priority' | 'assignee' | 'project' | 'parent';
export const people = ['林晓', '陈默', '苏明', '主智能体'] as const;
export const projects = ['桌面端', '运行时'] as const;
export const properties = {
  priority: '优先级',
  description: '描述',
  assignee: '负责人',
  start: '开始日期',
  due: '截止日期',
  project: '项目',
  labels: '标签',
  progress: '子任务进度',
  pullRequest: 'Pull Request',
};
export type CardProperties = Record<keyof typeof properties, boolean>;
export function initialProperties(details: boolean): CardProperties {
  return {
    priority: true,
    description: details,
    assignee: true,
    start: false,
    due: true,
    project: true,
    labels: details,
    progress: true,
    pullRequest: false,
  };
}

export function priorityFor(task: Pick<ExampleTask, 'priority' | 'lane'>): TaskPriority {
  return task.priority ?? (task.lane === 'high' ? 'high' : 'medium');
}

export function priorityLabel(priority: TaskPriority) {
  return priorities.find(({ id }) => id === priority)?.label ?? '';
}

export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(
    new Date(`${iso}T00:00:00`),
  );
}

export function dateValue(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export const columns = [
  { id: 'backlog', label: '待规划' },
  { id: 'planned', label: '待办' },
  { id: 'doing', label: '进行中' },
  { id: 'review', label: '审核中' },
  { id: 'blocked', label: '已阻塞' },
  { id: 'done', label: '已完成' },
  { id: 'cancelled', label: '已取消' },
];

export const lanes = [
  { id: 'high', label: '高优先级' },
  { id: 'normal', label: '常规优先级' },
];

export interface ExampleTask {
  id: string;
  title: string;
  column: string;
  lane: string;
  priority?: TaskPriority;
  parent?: string;
  project?: string;
  start?: string;
  pullRequest?: string;
  comments?: readonly string[];
  attachmentNames?: readonly string[];
  reacted?: boolean;
  updatedAt?: number;
  description?: string;
  assignee?: string;
  activity?: RunStatusValue;
  labels?: readonly string[];
  due?: string;
  progress?: string;
}

export const exampleTasks: readonly ExampleTask[] = [
  {
    id: 'BTN-121',
    title: '整理本地服务重连方案',
    column: 'planned',
    lane: 'high',
    description: '补充断线后的重试提示和恢复流程。',
    assignee: '林晓',
    labels: ['本地服务', '稳定性', '体验'],
    start: '2026-11-20',
    due: '2026-11-27',
    project: '运行时',
    pullRequest: 'PR 214',
  },
  {
    id: 'BTN-122',
    title: '校验智能体中断后恢复的任务进度',
    column: 'doing',
    lane: 'high',
    assignee: '主智能体',
    activity: 'pending',
    labels: ['智能体'],
    progress: '2 / 4',
  },
  {
    id: 'BTN-123',
    title: '补齐桌面窗口的键盘焦点顺序',
    column: 'doing',
    lane: 'normal',
    assignee: '陈默',
    activity: 'running',
    labels: ['无障碍'],
  },
  {
    id: 'BTN-124',
    title: '检查任务列表的窄屏布局',
    column: 'review',
    lane: 'normal',
    assignee: '苏明',
    due: '2026-11-30',
    project: '桌面端',
  },
  { id: 'BTN-125', title: '统一任务入口文案', column: 'done', lane: 'normal', priority: 'none' },
  { id: 'BTN-126', title: '整理重连测试记录', column: 'planned', lane: 'high', parent: 'BTN-121' },
];

export function moveTask(
  tasks: readonly ExampleTask[],
  event: KanbanCardMoveEvent,
  grouping: SwimlaneGrouping,
): readonly ExampleTask[] {
  const card = tasks.find(({ id }) => id === event.itemId);
  if (!card) {
    return tasks;
  }
  const next = {
    ...card,
    column: event.toColumnId,
    ...(event.toSwimlaneId && event.toSwimlaneId !== event.fromSwimlaneId
      ? lanePatch(grouping, event.toSwimlaneId)
      : {}),
  };
  const destination = tasks.filter(
    (item) =>
      item.column === next.column &&
      (!event.toSwimlaneId || laneFor(item, grouping) === event.toSwimlaneId),
  );
  const order = reorderKanbanIds(
    destination.map(({ id }) => id),
    card.id,
    event.targetItemId,
    event.edge ?? 'bottom',
  );
  const byId = new Map(tasks.map((item) => [item.id, item]));
  byId.set(card.id, next);
  const ordered = order.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
  const orderedIds = new Set(order);
  return [...tasks.filter((item) => !orderedIds.has(item.id)), ...ordered];
}

export function laneFor(task: ExampleTask, grouping: SwimlaneGrouping) {
  return grouping === 'priority' ? task.lane : (task[grouping] ?? 'none');
}

export function laneOptions(tasks: readonly ExampleTask[], grouping: SwimlaneGrouping) {
  if (grouping === 'priority') {
    return lanes;
  }
  if (grouping === 'assignee') {
    return [...people.map((id) => ({ id, label: id })), { id: 'none', label: '未分配' }];
  }
  if (grouping === 'project') {
    return [...projects.map((id) => ({ id, label: id })), { id: 'none', label: '无项目' }];
  }
  const titles = new Map(tasks.map(({ id, title }) => [id, title]));
  const parents = new Set(tasks.flatMap(({ parent }) => (parent ? [parent] : [])));
  return [
    ...Array.from(parents, (id) => ({ id, label: titles.get(id) ?? id })),
    { id: 'none', label: '无父任务' },
  ];
}

export function lanePatch(grouping: SwimlaneGrouping, lane: string): Partial<ExampleTask> {
  if (grouping === 'priority') {
    return { lane, priority: lane === 'high' ? 'high' : 'medium' };
  }
  return { [grouping]: lane === 'none' ? undefined : lane };
}

export function orderedTasks(tasks: readonly ExampleTask[], order: TaskOrder, ascending: boolean) {
  if (order === 'manual') {
    return tasks;
  }
  const direction = ascending ? 1 : -1;
  const rank = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 };
  const compare = {
    title: (a: ExampleTask, b: ExampleTask) => a.title.localeCompare(b.title, 'zh-CN'),
    due: (a: ExampleTask, b: ExampleTask) => (a.due ?? '').localeCompare(b.due ?? ''),
    priority: (a: ExampleTask, b: ExampleTask) => rank[priorityFor(a)] - rank[priorityFor(b)],
    updated: (a: ExampleTask, b: ExampleTask) => (a.updatedAt ?? 0) - (b.updatedAt ?? 0),
  };
  return [...tasks].sort((a, b) => {
    if (order === 'due' && Boolean(a.due) !== Boolean(b.due)) {
      return a.due ? -1 : 1;
    }
    return compare[order](a, b) * direction;
  });
}
