import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  IssueAgentHeaderChip,
  type MenuEntry,
  Tooltip,
} from '@batonai/ui/components';
import { Archive, Ellipsis, Link, PanelRight, RotateCcw, TaskPin, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  type Agent,
  type Issue,
  type IssueTask,
  ITaskBoardService,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from '../shared/agent-provider-icon';

export interface IssueDetailHeaderActionsProps {
  readonly issue: Issue;
  readonly identifier: string;
  readonly activeTask?: IssueTask;
  readonly activeTaskAgent?: Agent;
  readonly runningAction: boolean;
  readonly inspectorOpen: boolean;
  readonly onToggleInspector: () => void;
  readonly onStopTask?: (taskId: string) => void;
  readonly onBackToBoard: (projectId?: string) => void;
}

export const IssueDetailHeaderActions = observer(function IssueDetailHeaderActions({
  issue,
  identifier,
  activeTask,
  activeTaskAgent,
  runningAction,
  inspectorOpen,
  onToggleInspector,
  onStopTask,
  onBackToBoard,
}: IssueDetailHeaderActionsProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);

  const handleStop = usePersistCallback(() => {
    if (activeTask) {
      onStopTask?.(activeTask.taskId);
    }
  });

  const handleTogglePin = usePersistCallback(() => {
    void service.setIssuePinned(issue.issueId, !issue.pinnedAt);
  });

  const handleCopyLink = usePersistCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(identifier);
    }
  });

  const moreMenuItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'copy-link',
        label: t('copyIssueLink'),
        icon: <Link size={14} />,
        onSelect: handleCopyLink,
      },
      {
        id: 'pin',
        label: issue.pinnedAt ? t('unpinIssue') : t('pinIssue'),
        icon: <TaskPin size={14} aria-hidden="true" />,
        onSelect: () => {
          void service.setIssuePinned(issue.issueId, !issue.pinnedAt);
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
            void service.archiveIssue(issue.issueId).then(() => onBackToBoard(issue.projectId));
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
          void service.deleteIssue(issue.issueId).then(() => onBackToBoard(issue.projectId));
        },
      },
    ],
    [issue, onBackToBoard, service, t],
  );

  const pinLabel = issue.pinnedAt ? t('unpinIssue') : t('pinIssue');

  return (
    <>
      {activeTask && (
        <IssueAgentHeaderChip
          icon={<AgentProviderIcon provider={activeTaskAgent?.provider} size={13} />}
          label={t('issueAgentWorking', { name: activeTaskAgent?.name ?? 'Agent' })}
          stopLabel={t('stopAgent')}
          busy={runningAction}
          onStop={handleStop}
        />
      )}
      {activeTask && (
        <span aria-hidden="true" className="ml-1 mr-0.25 h-4 w-px shrink-0 bg-divider" />
      )}
      <Tooltip content={pinLabel}>
        <Button
          size="icon-sm"
          variant={issue.pinnedAt ? 'plain' : 'subtle'}
          aria-label={pinLabel}
          aria-pressed={Boolean(issue.pinnedAt)}
          onClick={handleTogglePin}
        >
          <TaskPin size={15} strokeWidth={1.9} className="size-3.75" aria-hidden="true" />
        </Button>
      </Tooltip>
      <DropdownMenu
        align="end"
        width="compact"
        items={moreMenuItems}
        trigger={
          <Button size="icon-sm" variant="subtle" aria-label={t('moreActions')}>
            <Ellipsis size={15} strokeWidth={1.8} className="size-3.75" aria-hidden="true" />
          </Button>
        }
      />
      <Tooltip content={t('toggleInspector')}>
        <Button
          size="icon-sm"
          variant={inspectorOpen ? 'selected' : 'subtle'}
          aria-label={t('toggleInspector')}
          aria-pressed={inspectorOpen}
          onClick={onToggleInspector}
        >
          <PanelRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </Tooltip>
    </>
  );
});
