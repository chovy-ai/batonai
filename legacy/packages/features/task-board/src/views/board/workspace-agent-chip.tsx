import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Tooltip } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from '../shared/agent-provider-icon';

export const WorkspaceAgentChip = observer(function WorkspaceAgentChip() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const handleToggle = usePersistCallback(() => {
    service.setBoardOnlyActiveAgents(!board.onlyActiveAgents);
  });

  if (board.activeAgentCount === 0) {
    return null;
  }

  const label = t('activeAgentsWorking', { count: board.activeAgentCount });
  const workingIds = new Set(
    [...board.issues.values()]
      .filter((issue) => issue.activeTaskId)
      .map((issue) => issue.assigneeId),
  );
  const workingAgents = board.orderedAgents
    .filter((agent) => workingIds.has(agent.agentId))
    .slice(0, 2);

  return (
    <Tooltip content={label}>
      <Button
        size="workspace-chip"
        variant={board.onlyActiveAgents ? 'selected' : 'working-plain'}
        aria-pressed={board.onlyActiveAgents}
        aria-label={label}
        onClick={handleToggle}
      >
        <span className="flex -space-x-1.5">
          {workingAgents.map((agent) => (
            <span
              key={agent.agentId}
              className="flex size-4.5 items-center justify-center rounded-full bg-muted ring-1 ring-background"
            >
              <AgentProviderIcon provider={agent.provider} size={12} />
            </span>
          ))}
        </span>
        <span className="font-mono text-task-meta tabular-nums">{board.activeAgentCount}</span>
      </Button>
    </Tooltip>
  );
});
