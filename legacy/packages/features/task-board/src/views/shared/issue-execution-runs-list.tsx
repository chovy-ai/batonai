import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ExecutionLogPanel } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueExecutionRunRow } from './issue-execution-run-row';

export interface IssueExecutionRunsListProps {
  readonly issueId: string;
  readonly selectedTaskId?: string;
  readonly onSelectTask?: (taskId: string) => void;
}

export const IssueExecutionRunsList = observer(function IssueExecutionRunsList({
  issueId,
  selectedTaskId,
  onSelectTask,
}: IssueExecutionRunsListProps) {
  const t = useTranslator(taskBoardMessages);
  const service = useService(ITaskBoardService);
  const detail = service.issueDetail(issueId);

  if (!detail || detail.tasks.length === 0) {
    return null;
  }

  return (
    <ExecutionLogPanel
      title={t('executionLog')}
      activeCount={
        detail.tasks.filter((task) => task.status === 'running' || task.status === 'preparing')
          .length
      }
    >
      {detail.tasks.map((task) => (
        <IssueExecutionRunRow
          key={task.taskId}
          task={task}
          agent={service.board.agents.get(task.agentId)}
          runNumber={detail.taskRunNumbers.get(task.taskId)}
          selected={
            selectedTaskId
              ? task.taskId === selectedTaskId
              : task.status === 'running' || task.status === 'preparing'
          }
          onSelect={onSelectTask}
        />
      ))}
    </ExecutionLogPanel>
  );
});
