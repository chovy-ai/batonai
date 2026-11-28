import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Button, Popover } from '@batonai/ui/components';
import { ListFilter } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { BoardFilterContent } from './board-filter-content';

export const BoardToolbar = observer(function BoardToolbar() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const hasFilters = board.activeFilterCount > 0 || board.query.trim().length > 0;
  const activeCount = board.activeFilterCount;

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Popover
        align="start"
        label={t('filterIssues')}
        showTriggerTooltip
        trigger={
          <Button
            size={hasFilters ? 'filter' : 'icon-sm'}
            variant={hasFilters ? 'working' : 'subtle'}
            aria-label={t('filterIssues')}
          >
            <ListFilter size={16} strokeWidth={hasFilters ? 1.85 : 1.8} aria-hidden="true" />
            {hasFilters && (
              <span className="font-mono text-task-chip">{Math.max(1, activeCount)}</span>
            )}
          </Button>
        }
      >
        <BoardFilterContent />
      </Popover>
    </div>
  );
});
