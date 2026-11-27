import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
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

  const handleClearFilters = usePersistCallback(() => {
    service.clearBoardFilters();
  });

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Popover
        align="start"
        label={t('filterIssues')}
        showTriggerTooltip
        trigger={
          <Button
            size="icon-sm"
            variant={hasFilters ? 'selected' : 'subtle'}
            aria-label={t('filterIssues')}
          >
            <span className="relative inline-flex items-center justify-center">
              <ListFilter size={16} aria-hidden="true" />
              {hasFilters && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-accent"
                />
              )}
            </span>
          </Button>
        }
      >
        <BoardFilterContent />
      </Popover>

      {hasFilters && (
        <Button size="compact" variant="subtle" onClick={handleClearFilters}>
          <span>{t('resetFilters')}</span>
          {activeCount > 0 && (
            <span className="font-mono text-task-badge tabular-nums text-muted-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      )}
    </div>
  );
});
