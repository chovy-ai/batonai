import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { CollectionList, type MenuEntry } from '@batonai/ui/components';
import { Archive, Maximize2, Pin, Play, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { type Issue, ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { formatIssueIdentifier } from '../shared/issue-format';
import { BoardBatchActions } from './board-batch-actions';
import { buildBoardListColumns } from './board-list-columns';

export interface BoardListViewProps {
  readonly onOpenIssue: (issueId: string) => void;
  readonly onPeekIssue: (issueId: string) => void;
}

function getIssueRowId(issue: Issue): string {
  return issue.issueId;
}

function getIssueRowLabel(issue: Issue): string {
  return `${formatIssueIdentifier(issue)} ${issue.title}`;
}

export const BoardListView = observer(function BoardListView({
  onOpenIssue,
  onPeekIssue,
}: BoardListViewProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const statusByKey = new Map(board.statuses.map((status) => [status.key, status]));
  const agents = new Map(board.agents);
  const selectedIds = new Set(board.selectedIds);
  const unreadIssueIds = board.unreadIssueIds;
  const childProgressByIssueId = board.childProgressByIssueId;

  const handleOpen = usePersistCallback((issue: Issue) => {
    if (board.openMode === 'peek') {
      onPeekIssue(issue.issueId);
    } else {
      onOpenIssue(issue.issueId);
    }
  });

  const handleSelectionChange = usePersistCallback((nextIds: ReadonlySet<string>) => {
    service.clearIssueSelection();
    for (const id of nextIds) {
      service.toggleIssueSelection(id);
    }
  });

  const columns = buildBoardListColumns(
    {
      statusByKey,
      agents,
      unreadIssueIds,
      childProgressByIssueId,
    },
    {
      title: t('issueTitleLabel'),
      status: t('statusLabel'),
      priority: t('priorityLabel'),
      assignee: t('assigneeLabel'),
      subIssues: t('subIssuesSection'),
      updatedAt: t('updatedAtLabel'),
      userAuthor: t('userAuthor'),
    },
  );

  const getRowMenu = useMemo(
    () =>
      (issue: Issue): MenuEntry[] => [
        {
          id: 'open',
          label: t('openFullPage'),
          icon: <Maximize2 size={13} aria-hidden="true" />,
          onSelect: () => onOpenIssue(issue.issueId),
        },
        {
          id: 'pin',
          label: issue.pinnedAt ? t('unpinIssue') : t('pinIssue'),
          icon: <Pin size={13} aria-hidden="true" />,
          onSelect: () => {
            void service.setIssuePinned(issue.issueId, !issue.pinnedAt);
          },
        },
        ...(issue.assigneeKind === 'agent'
          ? [
              {
                id: 'run',
                label: t('runAgent'),
                icon: <Play size={13} aria-hidden="true" />,
                onSelect: () => {
                  void service.runIssue(issue.issueId);
                },
              } satisfies MenuEntry,
            ]
          : []),
        { id: 'sep', type: 'separator' },
        {
          id: 'archive',
          label: t('archiveIssue'),
          icon: <Archive size={13} aria-hidden="true" />,
          onSelect: () => {
            void service.archiveIssue(issue.issueId);
          },
        },
        {
          id: 'delete',
          label: t('deleteIssue'),
          icon: <Trash size={13} aria-hidden="true" />,
          variant: 'destructive',
          onSelect: () => {
            void service.deleteIssue(issue.issueId);
          },
        },
      ],
    [onOpenIssue, service, t],
  );

  return (
    <div className="baton-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <CollectionList
        label={t('tasksTitle')}
        rows={board.filteredOrderedIssues}
        getRowId={getIssueRowId}
        getRowLabel={getIssueRowLabel}
        columns={columns}
        selectedIds={selectedIds}
        onSelectionChange={handleSelectionChange}
        onOpen={handleOpen}
        getRowMenu={getRowMenu}
        batchActions={<BoardBatchActions />}
      />
    </div>
  );
});
