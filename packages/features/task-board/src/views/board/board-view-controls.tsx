import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Select } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { type BoardSortBy, ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

function getSortLabelKey(sortBy: BoardSortBy) {
  switch (sortBy) {
    case 'position':
      return 'sortPosition';
    case 'priority':
      return 'sortPriority';
    case 'updated_at':
      return 'sortUpdatedAt';
    case 'created_at':
      return 'sortCreatedAt';
  }
}

export const BoardViewControls = observer(function BoardViewControls() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const sortOptions = useMemo(
    () => [
      { value: 'position', label: t('sortPosition') },
      { value: 'priority', label: t('sortPriority') },
      { value: 'updated_at', label: t('sortUpdatedAt') },
      { value: 'created_at', label: t('sortCreatedAt') },
    ],
    [t],
  );

  const handleSortChange = usePersistCallback((value: string) =>
    service.setBoardSortBy(value as BoardSortBy),
  );

  return (
    <div className="flex shrink-0 items-center">
      <Select
        value={board.sortBy}
        onValueChange={handleSortChange}
        options={sortOptions}
        size="sm"
        appearance="toolbar"
        showChevron
        selectedLabel={
          <span className="text-task-body text-subtle-foreground">
            {t('sortByPrefix', { value: t(getSortLabelKey(board.sortBy)) })}
          </span>
        }
        aria-label={t('sortByLabel')}
      />
    </div>
  );
});
