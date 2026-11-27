import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AttentionDot, Button, Tooltip } from '@batonai/ui/components';
import { Bot } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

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

  return (
    <Tooltip content={label}>
      <Button
        size="compact"
        shape="pill"
        variant={board.onlyActiveAgents ? 'selected' : 'outline'}
        aria-pressed={board.onlyActiveAgents}
        aria-label={label}
        onClick={handleToggle}
      >
        <AttentionDot tone="accent" />
        <Bot size={14} aria-hidden="true" className="size-3.5" />
        <span className="font-mono text-task-meta tabular-nums">{board.activeAgentCount}</span>
      </Button>
    </Tooltip>
  );
});
