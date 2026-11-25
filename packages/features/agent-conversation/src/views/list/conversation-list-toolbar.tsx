import { Button, DropdownMenu, type MenuEntry } from '@batonai/ui/components';
import {
  ArrowDownWideNarrow,
  Download,
  Ellipsis,
  FolderOpen,
  LayoutGrid,
  ListFilter,
  RotateCcw,
} from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type {
  ConversationFilterMode,
  ConversationGroupMode,
  ConversationSortMode,
} from './conversation-list-entries';

const SORT_OPTIONS: readonly { readonly value: ConversationSortMode; readonly label: string }[] = [
  { value: 'updated', label: '最近更新' },
  { value: 'created', label: '创建时间' },
  { value: 'title', label: '按标题' },
];

const FILTER_OPTIONS: readonly {
  readonly value: ConversationFilterMode;
  readonly label: string;
  readonly shortLabel?: string;
}[] = [
  { value: 'all', label: '全部对话' },
  { value: 'unread', label: '有未读回复', shortLabel: '未读' },
  { value: 'claude', label: '仅 Claude Code', shortLabel: 'Claude Code' },
  { value: 'codex', label: '仅 Codex', shortLabel: 'Codex' },
];

const GROUP_OPTIONS: readonly {
  readonly value: ConversationGroupMode;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { value: 'status', label: '按状态（进行中 / 已归档）', shortLabel: '按状态' },
  { value: 'none', label: '不分组', shortLabel: '不分组' },
];

interface HiddenProjectItem {
  readonly id: string;
  readonly title: string;
}

interface ConversationListToolbarActionsProps {
  readonly sortMode: ConversationSortMode;
  readonly filterMode: ConversationFilterMode;
  readonly groupMode: ConversationGroupMode;
  readonly hiddenProjects: readonly HiddenProjectItem[];
  readonly onSortModeChange: (mode: ConversationSortMode) => void;
  readonly onFilterModeChange: (mode: ConversationFilterMode) => void;
  readonly onGroupModeChange: (mode: ConversationGroupMode) => void;
  readonly onAddProject: () => void;
  readonly onOpenImport: () => void;
  readonly onRestoreProject: (id: string) => void;
}

export const ConversationListToolbarActions = memo(function ConversationListToolbarActions({
  sortMode,
  filterMode,
  groupMode,
  hiddenProjects,
  onSortModeChange,
  onFilterModeChange,
  onGroupModeChange,
  onAddProject,
  onOpenImport,
  onRestoreProject,
}: ConversationListToolbarActionsProps) {
  const menuItems = useMemo<readonly MenuEntry[]>(() => {
    const sortLabel = SORT_OPTIONS.find((item) => item.value === sortMode)?.label;
    const filterLabel = FILTER_OPTIONS.find((item) => item.value === filterMode)?.shortLabel;
    const groupLabel = GROUP_OPTIONS.find((item) => item.value === groupMode)?.shortLabel;

    return [
      { id: 'label-properties', type: 'label', label: '显示与筛选' },
      {
        id: 'sort',
        type: 'submenu',
        label: '排序',
        icon: <ArrowDownWideNarrow className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        value: sortLabel,
        items: SORT_OPTIONS.map((opt) => ({
          id: `sort-${opt.value}`,
          type: 'checkbox',
          label: opt.label,
          checked: sortMode === opt.value,
          onCheckedChange: () => onSortModeChange(opt.value),
        })),
      },
      {
        id: 'filter',
        type: 'submenu',
        label: '筛选',
        icon: <ListFilter className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        value: filterLabel,
        items: FILTER_OPTIONS.map((opt) => ({
          id: `filter-${opt.value}`,
          type: 'checkbox',
          label: opt.label,
          checked: filterMode === opt.value,
          onCheckedChange: () => onFilterModeChange(opt.value),
        })),
      },
      {
        id: 'group',
        type: 'submenu',
        label: '分组',
        icon: <LayoutGrid className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        value: groupLabel,
        items: GROUP_OPTIONS.map((opt) => ({
          id: `group-${opt.value}`,
          type: 'checkbox',
          label: opt.label,
          checked: groupMode === opt.value,
          onCheckedChange: () => onGroupModeChange(opt.value),
        })),
      },
      { id: 'sep-actions', type: 'separator' },
      { id: 'label-actions', type: 'label', label: '工作区' },
      {
        id: 'add-project',
        label: '添加项目文件夹…',
        icon: <FolderOpen className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: onAddProject,
      },
      {
        id: 'import-history',
        label: '导入本地对话…',
        icon: <Download className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: onOpenImport,
      },
      ...hiddenProjects.map(({ id, title }) => ({
        id: `restore-${id}`,
        label: `恢复项目：${title}`,
        icon: <RotateCcw className="size-3.5 text-muted-foreground" aria-hidden="true" />,
        onSelect: () => onRestoreProject(id),
      })),
    ];
  }, [
    filterMode,
    groupMode,
    hiddenProjects,
    onAddProject,
    onFilterModeChange,
    onGroupModeChange,
    onOpenImport,
    onRestoreProject,
    onSortModeChange,
    sortMode,
  ]);

  return (
    <DropdownMenu
      width="wide"
      align="end"
      items={menuItems}
      trigger={
        <Button
          variant={filterMode !== 'all' ? 'selected' : 'ghost'}
          size="icon-sm"
          aria-label="会话列表选项"
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      }
    />
  );
});
