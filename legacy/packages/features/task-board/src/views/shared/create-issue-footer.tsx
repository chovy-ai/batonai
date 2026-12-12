import { useTranslator } from '@batonai/ui';
import { Button, Kbd, Separator, Switch, Tooltip } from '@batonai/ui/components';
import { ArrowLeftRight } from '@batonai/ui/icons';
import { memo, useId } from 'react';
import { taskBoardMessages } from '../i18n';
import { CreateIssueAttachButton } from './create-issue-attach-button';

const CREATE_KEYS = ['Mod', 'Enter'] as const;

export interface CreateIssueFooterProps {
  readonly createAnother: boolean;
  readonly onCreateAnotherChange: (checked: boolean) => void;
  readonly canSubmit: boolean;
  readonly submitting: boolean;
  readonly mode: 'manual' | 'agent';
  readonly onSwitchMode: () => void;
  readonly onSubmit: () => void;
}

export const CreateIssueFooter = memo(function CreateIssueFooter({
  createAnother,
  onCreateAnotherChange,
  canSubmit,
  submitting,
  mode,
  onSwitchMode,
  onSubmit,
}: CreateIssueFooterProps) {
  const t = useTranslator(taskBoardMessages);
  const createAnotherId = useId();
  return (
    <footer className="relative flex h-14 shrink-0 items-center justify-between gap-3 px-5">
      <div className="absolute inset-x-0 top-0">
        <Separator tone="subtle" />
      </div>
      <CreateIssueAttachButton disabled={submitting} />
      <div className="flex items-center gap-3.5">
        <Button
          size="mode-switch"
          variant={mode === 'manual' ? 'working' : 'muted'}
          onClick={onSwitchMode}
          disabled={submitting}
        >
          <ArrowLeftRight size={14} strokeWidth={1.8} aria-hidden="true" className="size-3.5" />
          {t(mode === 'manual' ? 'switchToAgent' : 'switchToManual')}
        </Button>
        <div className="inline-flex items-center gap-1.75 text-task-property text-muted-foreground">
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
        <Tooltip content={mode === 'agent' ? t('agentCreateUnavailable') : t('createIssueTitle')}>
          <span className="-ml-1">
            <Button
              size="task-action"
              variant="default"
              disabled={!canSubmit || submitting || mode === 'agent'}
              onClick={onSubmit}
            >
              <span>
                {submitting
                  ? t('creating')
                  : mode === 'manual'
                    ? t('createIssueAction')
                    : t('create')}
              </span>
              <Kbd keys={CREATE_KEYS} size="action" />
            </Button>
          </span>
        </Tooltip>
      </div>
    </footer>
  );
});
