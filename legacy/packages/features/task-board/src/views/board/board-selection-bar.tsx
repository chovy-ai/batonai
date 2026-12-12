import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { SelectionBar } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { BoardBatchActions } from './board-batch-actions';

export const BoardSelectionBar = observer(function BoardSelectionBar() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const selectedCount = board.selectedIds.size;

  const handleClearSelection = usePersistCallback(() => {
    service.clearIssueSelection();
  });

  return (
    <SelectionBar
      compact
      count={selectedCount}
      summary={t('selectedIssuesSummary', { count: selectedCount })}
      clearLabel={t('clearSelection')}
      onClear={handleClearSelection}
      position="overlay"
      actions={<BoardBatchActions />}
    />
  );
});
