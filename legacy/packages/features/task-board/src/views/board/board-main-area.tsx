import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Button, EmptyState, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { BoardKanbanView } from './board-kanban-view';
import { BoardListView } from './board-list-view';
import { BoardSelectionBar } from './board-selection-bar';

export interface BoardMainAreaProps {
  readonly compactColumns: boolean;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onPeekIssue: (issueId: string) => void;
  readonly onCreateIssueInStatus: (statusKey: string) => void;
  readonly onRefresh: () => void;
  readonly onClearFilters: () => void;
}

export const BoardMainArea = observer(function BoardMainArea({
  compactColumns,
  onOpenIssue,
  onPeekIssue,
  onCreateIssueInStatus,
  onRefresh,
  onClearFilters,
}: BoardMainAreaProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;
  const hasIssues = board.issues.size > 0;
  const hasFilteredIssues = board.filteredOrderedIssues.length > 0;

  let bodyNode: ReactNode;
  if (board.status === 'loading' && !hasIssues) {
    bodyNode = (
      <div className="flex flex-1 items-center justify-center gap-2 text-caption text-muted-foreground">
        <Spinner size="default" />
        <span>{t('loadingBoard')}</span>
      </div>
    );
  } else if (board.status === 'error' && !hasIssues) {
    bodyNode = (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          kind="initial"
          title={t('loadBoardFailed')}
          description={board.error?.message}
          action={
            <Button size="sm" variant="outline" onClick={onRefresh}>
              {t('retry')}
            </Button>
          }
        />
      </div>
    );
  } else if (!hasFilteredIssues && board.activeFilterCount > 0) {
    bodyNode = (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          kind="no-results"
          title={t('emptyFilteredTitle')}
          description={t('emptyFilteredDescription')}
          action={
            <Button size="sm" variant="outline" onClick={onClearFilters}>
              {t('clearFilters')}
            </Button>
          }
        />
      </div>
    );
  } else if (board.viewMode === 'list') {
    bodyNode = <BoardListView onOpenIssue={onOpenIssue} onPeekIssue={onPeekIssue} />;
  } else {
    bodyNode = (
      <BoardKanbanView
        compactColumns={compactColumns}
        onOpenIssue={onOpenIssue}
        onPeekIssue={onPeekIssue}
        onCreateIssueInStatus={onCreateIssueInStatus}
      />
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {bodyNode}
      {board.viewMode !== 'list' && <BoardSelectionBar />}
    </div>
  );
});
