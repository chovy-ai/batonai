import { useTranslator } from '@batonai/ui';
import { Button, Kbd, Separator, Switch } from '@batonai/ui/components';
import { memo, useId } from 'react';
import { taskBoardMessages } from '../i18n';

export interface CreateIssueFooterProps {
  readonly createAnother: boolean;
  readonly onCreateAnotherChange: (checked: boolean) => void;
  readonly canSubmit: boolean;
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onSubmit: () => void;
}

export const CreateIssueFooter = memo(function CreateIssueFooter({
  createAnother,
  onCreateAnotherChange,
  canSubmit,
  submitting,
  onCancel,
  onSubmit,
}: CreateIssueFooterProps) {
  const t = useTranslator(taskBoardMessages);
  const createAnotherId = useId();

  return (
    <>
      <Separator tone="subtle" />
      <footer className="flex items-center justify-between gap-3 px-5 py-3">
        <div className="inline-flex items-center gap-2 text-task-meta text-muted-foreground">
          <Switch
            id={createAnotherId}
            size="compact"
            checked={createAnother}
            onCheckedChange={onCreateAnotherChange}
          />
          <label htmlFor={createAnotherId} className="cursor-pointer select-none">
            {t('createAnother')}
          </label>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={submitting} onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button
            size="sm"
            variant="default"
            disabled={!canSubmit || submitting}
            onClick={onSubmit}
          >
            <span>{submitting ? t('creating') : t('createIssueTitle')}</span>
            <Kbd size="sm">⌘↵</Kbd>
          </Button>
        </div>
      </footer>
    </>
  );
});
