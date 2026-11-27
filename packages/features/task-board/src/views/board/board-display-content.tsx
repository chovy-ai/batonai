import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Select, Separator, Switch } from '@batonai/ui/components';
import { List, Maximize2, PanelRight, RefreshCw, SquareKanban } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useId, useMemo } from 'react';
import { type BoardSortBy, ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { BoardHiddenColumns } from './board-hidden-columns';

export interface BoardDisplayContentProps {
  readonly onRefresh: () => void;
}

export const BoardDisplayContent = observer(function BoardDisplayContent({
  onRefresh,
}: BoardDisplayContentProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;
  const subIssuesId = useId();
  const archivedId = useId();

  const sortOptions = useMemo(
    () => [
      { value: 'position', label: t('sortPosition') },
      { value: 'priority', label: t('sortPriority') },
      { value: 'updated_at', label: t('sortUpdatedAt') },
      { value: 'created_at', label: t('sortCreatedAt') },
    ],
    [t],
  );

  const handleBoardView = usePersistCallback(() => service.setBoardViewMode('board'));
  const handleListView = usePersistCallback(() => service.setBoardViewMode('list'));
  const handleSortChange = usePersistCallback((value: string) => {
    service.setBoardSortBy(value as BoardSortBy);
  });
  const handlePeekMode = usePersistCallback(() => service.setBoardOpenMode('peek'));
  const handleFullMode = usePersistCallback(() => service.setBoardOpenMode('full'));
  const handleToggleSubIssues = usePersistCallback((checked: boolean) => {
    service.setBoardIncludeSubIssues(checked);
  });
  const handleToggleArchived = usePersistCallback((checked: boolean) => {
    void service.setBoardIncludeArchived(checked);
  });
  const handleRestoreColumn = usePersistCallback((statusKey: string) => {
    service.toggleColumnCollapsed(statusKey);
  });

  const hiddenStatuses = board.visibleStatuses.filter((status) =>
    board.collapsedStatuses.has(status.key),
  );

  return (
    <div className="flex w-64 flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-micro font-semibold text-muted-foreground">{t('viewModeLabel')}</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            variant={board.viewMode === 'board' ? 'selected' : 'outline'}
            aria-pressed={board.viewMode === 'board'}
            onClick={handleBoardView}
          >
            <SquareKanban size={14} aria-hidden="true" className="size-3.5" />
            <span className="text-task-meta">{t('viewModeBoard')}</span>
          </Button>
          <Button
            size="sm"
            variant={board.viewMode === 'list' ? 'selected' : 'outline'}
            aria-pressed={board.viewMode === 'list'}
            onClick={handleListView}
          >
            <List size={14} aria-hidden="true" className="size-3.5" />
            <span className="text-task-meta">{t('viewModeList')}</span>
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-task-body text-subtle-foreground">{t('sortByLabel')}</span>
        <div className="w-32 shrink-0">
          <Select
            value={board.sortBy}
            onValueChange={handleSortChange}
            options={sortOptions}
            size="sm"
            aria-label={t('sortByLabel')}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-micro font-semibold text-muted-foreground">{t('openModeLabel')}</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            variant={board.openMode === 'peek' ? 'selected' : 'outline'}
            aria-pressed={board.openMode === 'peek'}
            onClick={handlePeekMode}
          >
            <PanelRight size={14} aria-hidden="true" className="size-3.5" />
            <span className="truncate text-task-meta">{t('openModePeek')}</span>
          </Button>
          <Button
            size="sm"
            variant={board.openMode === 'full' ? 'selected' : 'outline'}
            aria-pressed={board.openMode === 'full'}
            onClick={handleFullMode}
          >
            <Maximize2 size={14} aria-hidden="true" className="size-3.5" />
            <span className="truncate text-task-meta">{t('openModeFull')}</span>
          </Button>
        </div>
      </div>

      <Separator tone="subtle" />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-task-body text-foreground">
          <label htmlFor={subIssuesId} className="cursor-pointer select-none">
            {t('showSubIssues')}
          </label>
          <Switch
            id={subIssuesId}
            size="compact"
            checked={board.includeSubIssues}
            onCheckedChange={handleToggleSubIssues}
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-task-body text-foreground">
          <label htmlFor={archivedId} className="cursor-pointer select-none">
            {t('includeArchived')}
          </label>
          <Switch
            id={archivedId}
            size="compact"
            checked={board.includeArchived}
            onCheckedChange={handleToggleArchived}
          />
        </div>
      </div>

      <BoardHiddenColumns hiddenStatuses={hiddenStatuses} onRestore={handleRestoreColumn} />

      <Separator tone="subtle" />

      <Button size="compact" variant="ghost" onClick={onRefresh}>
        <RefreshCw size={14} aria-hidden="true" className="size-3.5" />
        <span>{t('refreshBoard')}</span>
      </Button>
    </div>
  );
});
