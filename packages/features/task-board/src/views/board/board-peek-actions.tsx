import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  IssueAgentHeaderChip,
  type MenuEntry,
  Tooltip,
} from '@batonai/ui/components';
import { Archive, Copy, Ellipsis, RotateCcw, TaskPin, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  type Issue,
  type IssueTask,
  ITaskBoardService,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from '../shared/agent-provider-icon';
import { formatIssueIdentifier } from '../shared/issue-format';

export interface BoardPeekActionsProps {
  readonly issue: Issue;
  readonly activeTask?: IssueTask;
  readonly onClose: () => void;
}

export const BoardPeekActions = observer(function BoardPeekActions({
  issue,
  activeTask,
  onClose,
}: BoardPeekActionsProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const identifier = formatIssueIdentifier(issue);

  const handleTogglePin = usePersistCallback(() => {
    void service.setIssuePinned(issue.issueId, !issue.pinnedAt);
  });

  const moreMenuItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'copy-id',
        label: t('copyIssueId'),
        icon: <Copy size={14} aria-hidden="true" />,
        onSelect: () => {
          if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(identifier);
          }
        },
      },
      {
        id: 'archive',
        label: issue.archivedAt ? t('restoreIssue') : t('archiveIssue'),
        icon: issue.archivedAt ? (
          <RotateCcw size={14} aria-hidden="true" />
        ) : (
          <Archive size={14} aria-hidden="true" />
        ),
        onSelect: () => {
          if (issue.archivedAt) {
            void service.restoreIssue(issue.issueId);
          } else {
            void service.archiveIssue(issue.issueId).then(onClose);
          }
        },
      },
      { id: 'sep', type: 'separator' },
      {
        id: 'delete',
        label: t('deleteIssue'),
        icon: <Trash size={14} aria-hidden="true" />,
        variant: 'destructive',
        onSelect: () => {
          void service.deleteIssue(issue.issueId).then(onClose);
        },
      },
    ],
    [identifier, issue.archivedAt, issue.issueId, onClose, service, t],
  );

  const activeAgent = activeTask ? service.board.agents.get(activeTask.agentId) : undefined;
  const stop = usePersistCallback(() => {
    if (activeTask) {
      void service.cancelIssueTask(issue.issueId, activeTask.taskId);
    }
  });
  const pinLabel = issue.pinnedAt ? t('unpinIssue') : t('pinIssue');

  return (
    <div className="flex shrink-0 items-center gap-0 [&>button]:size-6">
      {activeTask && (
        <>
          <IssueAgentHeaderChip
            compact
            icon={<AgentProviderIcon provider={activeAgent?.provider} size={12} />}
            label={t('working')}
            stopLabel={t('stopAgent')}
            onStop={stop}
          />
          <span aria-hidden="true" className="ml-2.5 mr-2 h-3 w-px -translate-x-1/2 bg-control" />
        </>
      )}
      <Tooltip content={pinLabel}>
        <Button
          size="icon-xs"
          variant={issue.pinnedAt ? 'selected' : 'ghost'}
          aria-label={pinLabel}
          aria-pressed={Boolean(issue.pinnedAt)}
          onClick={handleTogglePin}
        >
          <TaskPin size={14} strokeWidth={1.85} aria-hidden="true" className="size-3.5" />
        </Button>
      </Tooltip>
      <DropdownMenu
        align="end"
        width="compact"
        items={moreMenuItems}
        trigger={
          <Button size="icon-xs" variant="ghost" aria-label={t('moreActions')}>
            <Ellipsis
              size={14}
              strokeWidth={1.85}
              aria-hidden="true"
              className="size-3.5 text-muted-foreground"
            />
          </Button>
        }
      />
    </div>
  );
});
