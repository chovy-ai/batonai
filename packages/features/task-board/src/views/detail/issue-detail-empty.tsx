import { useTranslator } from '@batonai/ui';
import { Button, EmptyState, Spinner } from '@batonai/ui/components';
import { ArrowLeft } from '@batonai/ui/icons';
import { memo } from 'react';
import { taskBoardMessages } from '../i18n';

export interface IssueDetailEmptyProps {
  readonly loading: boolean;
  readonly onBack: () => void;
}

export const IssueDetailEmpty = memo(function IssueDetailEmpty({
  loading,
  onBack,
}: IssueDetailEmptyProps) {
  const t = useTranslator(taskBoardMessages);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-caption text-muted-foreground">
        <Spinner size="default" />
        <span>{t('loadingBoard')}</span>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <EmptyState
        kind="initial"
        title={t('issueNotFound')}
        description={t('issueNotFoundDescription')}
        action={
          <Button size="sm" variant="outline" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" />
            {t('backToBoard')}
          </Button>
        }
      />
    </div>
  );
});
