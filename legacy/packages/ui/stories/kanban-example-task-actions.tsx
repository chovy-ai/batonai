import type { MenuEntry } from '@batonai/ui/components';
import {
  CalendarDays,
  Check,
  ExternalLink,
  KanbanPriorityIcon,
  Link,
  Monitor,
  Pencil,
  Pin,
  Plus,
  Trash,
  User,
} from '@batonai/ui/icons';
import {
  columns,
  dateLabel,
  type ExampleTask,
  people,
  priorities,
  priorityFor,
  priorityLabel,
} from './kanban-example-data';

export type TaskEditor = 'rename' | 'subtask' | 'start' | 'due' | 'delete' | 'parent';

const separator = (id: string): MenuEntry => ({ id, type: 'separator' });

export function taskActions(
  task: ExampleTask,
  readOnly: boolean,
  onOpen: () => void,
  onPreview: (() => void) | undefined,
  onUpdate: (patch: Partial<ExampleTask>) => void,
  openEditor: (action: TaskEditor) => void,
): readonly MenuEntry[] {
  const priority = priorityFor(task);
  const schedule = (field: 'start' | 'due', label: string): MenuEntry => {
    const current = task[field];
    return {
      type: 'submenu',
      id: field,
      label,
      icon: <CalendarDays size={14} />,
      value: current && dateLabel(current),
      items: [
        { id: 'change', label: `设置${label}`, onSelect: () => openEditor(field) },
        {
          id: 'clear',
          label: `清除${label}`,
          disabled: !current,
          onSelect: () => onUpdate({ [field]: undefined }),
        },
      ],
    };
  };

  return [
    ...(!readOnly
      ? [
          {
            id: 'rename',
            label: '重命名任务',
            icon: <Pencil size={14} />,
            onSelect: () => {
              openEditor('rename');
            },
          },
          {
            id: 'subtask',
            label: '创建子任务',
            icon: <Plus size={14} />,
            onSelect: () => {
              openEditor('subtask');
            },
          },
          separator('edit'),
          {
            type: 'submenu' as const,
            id: 'status',
            label: '状态',
            value: columns.find(({ id }) => id === task.column)?.label,
            items: columns.map(({ id, label }) => ({
              id,
              label,
              icon: id === task.column && <Check size={14} />,
              onSelect: () => onUpdate({ column: id }),
            })),
          },
          {
            type: 'submenu' as const,
            id: 'priority',
            label: '优先级',
            icon: <KanbanPriorityIcon priority={priority} />,
            value: priorityLabel(priority),
            items: priorities.map(({ id, label }) => ({
              id,
              label,
              icon: <KanbanPriorityIcon priority={id} />,
              onSelect: () => onUpdate({ priority: id }),
            })),
          },
          {
            type: 'submenu' as const,
            id: 'assignee',
            label: '负责人',
            icon: <User size={14} />,
            value: task.assignee ?? '未分配',
            items: ['未分配', ...people].map((person) => ({
              id: person,
              label: person,
              onSelect: () => onUpdate({ assignee: person === '未分配' ? undefined : person }),
            })),
          },
          schedule('start', '开始日期'),
          schedule('due', '截止日期'),
          separator('navigation'),
        ]
      : []),
    ...(onPreview ? [{ id: 'preview', label: '预览任务', onSelect: onPreview }] : []),
    { id: 'open', label: '在新标签页打开', icon: <ExternalLink size={14} />, onSelect: onOpen },
    {
      id: 'desktop',
      label: '在桌面端打开',
      icon: <Monitor size={14} />,
      disabled: true,
      onSelect: onOpen,
    },
    {
      id: 'pin',
      label: '固定到侧边栏',
      icon: <Pin size={14} />,
      disabled: true,
      onSelect() {},
    },
    {
      id: 'copy-link',
      label: '复制链接',
      icon: <Link size={14} />,
      disabled: true,
      onSelect() {},
    },
    {
      id: 'workdir',
      label: '复制本地 workdir 路径',
      icon: <Link size={14} />,
      disabled: true,
      onSelect() {},
    },
    ...(!readOnly
      ? [
          separator('destructive'),
          {
            type: 'submenu' as const,
            id: 'relation',
            label: '关系',
            icon: <Link size={14} />,
            items: [
              { id: 'parent', label: '设置父任务', onSelect: () => openEditor('parent') },
              ...(task.parent
                ? [
                    {
                      id: 'clear-parent',
                      label: '移除父任务',
                      onSelect: () => onUpdate({ parent: undefined }),
                    },
                  ]
                : []),
              { id: 'child', label: '添加子任务', onSelect: () => openEditor('subtask') },
            ],
          },
          {
            id: 'delete',
            label: '删除任务',
            variant: 'destructive' as const,
            icon: <Trash size={14} />,
            onSelect: () => openEditor('delete'),
          },
        ]
      : []),
  ];
}
