import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry } from '@batonai/ui/components';
import { ChevronDown } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { ALL_PRIORITIES } from '../shared/issue-format';

const PRIORITY_KEY = {
  urgent: 'priorityUrgent',
  high: 'priorityHigh',
  medium: 'priorityMedium',
  low: 'priorityLow',
  none: 'priorityNone',
} as const;

export const BoardBatchActions = observer(function BoardBatchActions() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const batchStatusItems: MenuEntry[] = useMemo(
    () =>
      board.visibleStatuses.map((status) => ({
        id: status.key,
        label: status.name,
        onSelect: () => {
          void service
            .batchUpdateIssues({ issueIds: [...board.selectedIds], status: status.key })
            .then(() => service.clearIssueSelection());
        },
      })),
    [board.selectedIds, board.visibleStatuses, service],
  );

  const batchPriorityItems: MenuEntry[] = useMemo(
    () =>
      ALL_PRIORITIES.map((priority) => ({
        id: priority,
        label: t(PRIORITY_KEY[priority]),
        onSelect: () => {
          void service
            .batchUpdateIssues({ issueIds: [...board.selectedIds], priority })
            .then(() => service.clearIssueSelection());
        },
      })),
    [board.selectedIds, service, t],
  );

  const batchAssigneeItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'clear',
        label: t('unassigned'),
        onSelect: () => {
          void service
            .batchUpdateIssues({ issueIds: [...board.selectedIds], clearAssignee: true })
            .then(() => service.clearIssueSelection());
        },
      },
      {
        id: 'user',
        label: t('assigneeUser'),
        onSelect: () => {
          void service
            .batchUpdateIssues({
              issueIds: [...board.selectedIds],
              assigneeKind: 'user',
              assigneeId: 'user',
            })
            .then(() => service.clearIssueSelection());
        },
      },
      ...board.orderedAgents.map((agent) => ({
        id: agent.agentId,
        label: agent.name,
        onSelect: () => {
          void service
            .batchUpdateIssues({
              issueIds: [...board.selectedIds],
              assigneeKind: 'agent',
              assigneeId: agent.agentId,
            })
            .then(() => service.clearIssueSelection());
        },
      })),
    ],
    [board.orderedAgents, board.selectedIds, service, t],
  );

  const handleBatchDelete = usePersistCallback(() => {
    const ids = [...board.selectedIds];
    void Promise.all(ids.map((id) => service.deleteIssue(id))).then(() =>
      service.clearIssueSelection(),
    );
  });

  return (
    <>
      <div className="grid min-w-19.75">
        <DropdownMenu
          width="compact"
          items={batchStatusItems}
          trigger={
            <Button size="task-batch" variant="outline">
              <span>{t('batchMoveStatus')}</span>
              <ChevronDown size={12} aria-hidden="true" className="size-3" />
            </Button>
          }
        />
      </div>
      <div className="grid min-w-21.5">
        <DropdownMenu
          width="compact"
          items={batchPriorityItems}
          trigger={
            <Button size="task-batch" variant="outline">
              <span>{t('batchPriority')}</span>
              <ChevronDown size={12} aria-hidden="true" className="size-3" />
            </Button>
          }
        />
      </div>
      <div className="grid min-w-23.5">
        <DropdownMenu
          width="compact"
          items={batchAssigneeItems}
          trigger={
            <Button size="task-batch" variant="outline">
              <span>{t('batchAssign')}</span>
              <ChevronDown size={12} aria-hidden="true" className="size-3" />
            </Button>
          }
        />
      </div>
      <div className="grid min-w-15.25">
        <Button size="task-batch" variant="destructive" onClick={handleBatchDelete}>
          <span>{t('deleteIssue')}</span>
        </Button>
      </div>
    </>
  );
});
