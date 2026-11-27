import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, Tooltip } from '@batonai/ui/components';
import {
  Archive,
  Ellipsis,
  Link,
  LoaderCircle,
  PanelRight,
  Pin,
  RotateCcw,
  Trash,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  type Issue,
  type IssueTask,
  ITaskBoardService,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { formatElapsedDuration } from '../shared/issue-format';

export interface IssueDetailHeaderActionsProps {
  readonly issue: Issue;
  readonly identifier: string;
  readonly activeTask?: IssueTask;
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

  const handleCopyLink = usePersistCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(identifier);
    }
  });

  const moreMenuItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'pin',
        label: issue.pinnedAt ? t('unpinIssue') : t('pinIssue'),
        icon: <Pin size={13} aria-hidden="true" />,
        onSelect: () => {
          void service.setIssuePinned(issue.issueId, !issue.pinnedAt);
        },
      },
      {
        id: 'archive',
        label: issue.archivedAt ? t('restoreIssue') : t('archiveIssue'),
        icon: issue.archivedAt ? (
          <RotateCcw size={13} aria-hidden="true" />
        ) : (
          <Archive size={13} aria-hidden="true" />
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
        icon: <Trash size={13} aria-hidden="true" />,
        variant: 'destructive',
        onSelect: () => {
          void service.deleteIssue(issue.issueId).then(() => onBackToBoard(issue.projectId));
        },
      },
    ],
    [issue, onBackToBoard, service, t],
  );

  const activeElapsed = activeTask
    ? formatElapsedDuration(activeTask.startedAt ?? activeTask.queuedAt)
    : '';

  return (
    <>
      {activeTask && (
        <div className="flex items-center gap-5.25">
          <span className="inline-flex items-center gap-1.25 task-text-baseline font-mono text-micro font-medium tabular-nums text-subtle-foreground">
            <LoaderCircle size={12} aria-hidden="true" className="size-3 animate-spin" />
            <span>
              {activeElapsed
                ? `${t('executionRunning')} · ${activeElapsed}`
                : t('executionRunning')}
            </span>
          </span>
          <Button
            size="compact"
            variant="destructive"
            disabled={runningAction}
            onClick={handleStop}
          >
            {t('stopAgent')}
          </Button>
        </div>
      )}
      <Tooltip content={t('copyIssueLink')}>
        <Button
          size="icon-xs"
          variant="subtle"
          aria-label={t('copyIssueLink')}
          onClick={handleCopyLink}
        >
          <Link size={14} aria-hidden="true" />
        </Button>
      </Tooltip>
      <DropdownMenu
        align="end"
        width="compact"
        items={moreMenuItems}
        trigger={
          <Button size="icon-xs" variant="subtle" aria-label={identifier}>
            <Ellipsis size={14} aria-hidden="true" />
          </Button>
        }
      />
      <Tooltip content={t('toggleInspector')}>
        <Button
          size="icon-sm"
          variant={inspectorOpen ? 'selected' : 'subtle'}
          aria-label={t('toggleInspector')}
          onClick={onToggleInspector}
        >
          <PanelRight size={14} aria-hidden="true" className="size-3.5" />
        </Button>
      </Tooltip>
    </>
  );
});
