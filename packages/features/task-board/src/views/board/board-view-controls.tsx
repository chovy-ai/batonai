import { useTranslator } from '@batonai/ui';
import { Button, Popover } from '@batonai/ui/components';
import { Columns3 } from '@batonai/ui/icons';
import { memo } from 'react';
import { taskBoardMessages } from '../i18n';
import { BoardDisplayContent } from './board-display-content';

export interface BoardViewControlsProps {
  readonly onRefresh: () => void;
}

export const BoardViewControls = memo(function BoardViewControls({
  onRefresh,
}: BoardViewControlsProps) {
  const t = useTranslator(taskBoardMessages);

  return (
    <Popover
      align="end"
      label={t('displayOptions')}
      showTriggerTooltip
      trigger={
        <Button size="icon-sm" variant="subtle" aria-label={t('displayOptions')}>
          <Columns3 size={16} aria-hidden="true" />
        </Button>
      }
    >
      <BoardDisplayContent onRefresh={onRefresh} />
    </Popover>
  );
});
