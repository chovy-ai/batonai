import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Separator } from '@batonai/ui/components';
import { Eye } from '@batonai/ui/icons';
import { memo } from 'react';
import type { IssueStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueStatusIcon } from '../shared/issue-status-icon';

export interface BoardHiddenColumnsProps {
  readonly hiddenStatuses: readonly IssueStatus[];
  readonly onRestore: (statusKey: string) => void;
}

const HiddenColumnRow = memo(function HiddenColumnRow({
  status,
  onRestore,
}: {
  readonly status: IssueStatus;
  readonly onRestore: (statusKey: string) => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const handleRestore = usePersistCallback(() => {
    onRestore(status.key);
  });

  return (
    <Button
      size="compact"
      variant="ghost"
      aria-label={t('showColumn', { name: status.name })}
      onClick={handleRestore}
    >
      <span className="flex w-full min-w-0 items-center gap-1.5 text-left">
        <IssueStatusIcon statusKey={status.key} category={status.category} size={14} />
        <span className="min-w-0 flex-1 truncate">{status.name}</span>
        <Eye size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </span>
    </Button>
  );
});

export const BoardHiddenColumns = memo(function BoardHiddenColumns({
  hiddenStatuses,
  onRestore,
}: BoardHiddenColumnsProps) {
  const t = useTranslator(taskBoardMessages);
  if (hiddenStatuses.length === 0) {
    return null;
  }

  return (
    <>
      <Separator tone="subtle" />
      <div className="flex flex-col gap-1">
        <span className="text-micro font-semibold text-muted-foreground">
          {t('hiddenColumnsLabel')}
        </span>
        <div className="flex flex-col gap-0.5">
          {hiddenStatuses.map((status) => (
            <HiddenColumnRow key={status.key} status={status} onRestore={onRestore} />
          ))}
        </div>
      </div>
    </>
  );
});
