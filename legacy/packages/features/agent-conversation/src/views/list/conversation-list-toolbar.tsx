import { useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry } from '@batonai/ui/components';
import { Check, Download, Ellipsis, FolderPlus, RotateCcw } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import { conversationMessages } from '../i18n';
import type {
  ConversationFilterMode,
  ConversationGroupMode,
  ConversationSortMode,
} from './conversation-list-entries';

const SORT_OPTION_KEYS = [
  { value: 'updated', labelKey: 'sortUpdated' },
  { value: 'created', labelKey: 'sortCreated' },
  { value: 'title', labelKey: 'sortTitle' },
] as const;

const FILTER_OPTION_KEYS = [
  { value: 'all', labelKey: 'filterAll', shortLabelKey: undefined },
  { value: 'unread', labelKey: 'filterUnread', shortLabelKey: 'filterUnreadShort' },
  { value: 'claude', labelKey: 'filterClaude', shortLabel: 'Claude Code' },
  { value: 'codex', labelKey: 'filterCodex', shortLabel: 'Codex' },
  { value: 'antigravity', labelKey: 'filterAntigravity', shortLabel: 'Antigravity' },
] as const;

const GROUP_OPTION_KEYS = [
  { value: 'status', labelKey: 'groupStatus', shortLabelKey: 'groupStatusShort' },
  { value: 'none', labelKey: 'groupNone', shortLabelKey: 'groupNone' },
] as const;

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
  const t = useTranslator(conversationMessages);
  const menuItems = useMemo<readonly MenuEntry[]>(() => {
    const sortOpt = SORT_OPTION_KEYS.find((item) => item.value === sortMode);
    const filterOpt = FILTER_OPTION_KEYS.find((item) => item.value === filterMode);
    const groupOpt = GROUP_OPTION_KEYS.find((item) => item.value === groupMode);
    const sortLabel = sortOpt ? t(sortOpt.labelKey) : undefined;
    const filterLabel = filterOpt
      ? 'shortLabel' in filterOpt
        ? filterOpt.shortLabel
        : filterOpt.shortLabelKey
          ? t(filterOpt.shortLabelKey)
          : undefined
      : undefined;
    const groupLabel = groupOpt ? t(groupOpt.shortLabelKey) : undefined;

    return [
      { id: 'label-properties', type: 'label', label: t('toolbarDisplayAndFilter') },
      {
        id: 'sort',
        type: 'submenu',
        label: `${t('toolbarSort')}: ${sortLabel}`,
        indicator: <Check size={15} className="text-link" aria-hidden="true" />,
        items: SORT_OPTION_KEYS.map((opt) => ({
          id: `sort-${opt.value}`,
          type: 'checkbox',
          label: t(opt.labelKey),
          checked: sortMode === opt.value,
          onCheckedChange: () => onSortModeChange(opt.value),
        })),
      },
      {
        id: 'filter',
        type: 'submenu',
        label: `${t('toolbarFilter')}: ${filterLabel ?? t('filterAll')}`,
        value: t('toolbarFilterHint'),

        items: FILTER_OPTION_KEYS.map((opt) => ({
          id: `filter-${opt.value}`,
          type: 'checkbox',
          label: t(opt.labelKey),
          checked: filterMode === opt.value,
          onCheckedChange: () => onFilterModeChange(opt.value),
        })),
      },
      {
        id: 'group',
        type: 'submenu',
        label: `${t('toolbarGroup')}: ${groupLabel}`,
        indicator: <Check size={15} className="text-link" aria-hidden="true" />,
        items: GROUP_OPTION_KEYS.map((opt) => ({
          id: `group-${opt.value}`,
          type: 'checkbox',
          label: t(opt.labelKey),
          checked: groupMode === opt.value,
          onCheckedChange: () => onGroupModeChange(opt.value),
        })),
      },
      { id: 'sep-actions', type: 'separator' },
      { id: 'label-actions', type: 'label', label: t('toolbarWorkspace') },
      {
        id: 'add-project',
        label: t('toolbarAddProjectFolder'),
        icon: (
          <FolderPlus
            strokeWidth={1.75}
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        ),
        onSelect: onAddProject,
      },
      {
        id: 'import-history',
        label: t('toolbarImportLocalConversations'),
        icon: (
          <Download
            strokeWidth={1.75}
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        ),
        onSelect: onOpenImport,
      },
      ...hiddenProjects.map(({ id, title }) => ({
        id: `restore-${id}`,
        label: t('toolbarRestoreProject', { title }),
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
    t,
  ]);

  return (
    <DropdownMenu
      width="conversation-list"
      align="end"
      items={menuItems}
      trigger={
        <Button
          variant={filterMode !== 'all' ? 'selected' : 'subtle'}
          size="icon-sm"
          aria-label={t('toolbarListOptions')}
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      }
    />
  );
});
