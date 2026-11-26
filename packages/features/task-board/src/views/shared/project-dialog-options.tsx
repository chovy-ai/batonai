import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Field, Select } from '@batonai/ui/components';
import { memo, useMemo } from 'react';
import type { ProjectExecutionMode, ProjectStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { PROJECT_STATUS_KEY, PROJECT_STATUSES } from './project-dialog-save';

export interface ProjectDialogOptionsProps {
  readonly isEdit: boolean;
  readonly executionMode: ProjectExecutionMode;
  readonly onExecutionModeChange: (mode: ProjectExecutionMode) => void;
  readonly status: ProjectStatus;
  readonly onStatusChange: (status: ProjectStatus) => void;
}

export const ProjectDialogOptions = memo(function ProjectDialogOptions({
  isEdit,
  executionMode,
  onExecutionModeChange,
  status,
  onStatusChange,
}: ProjectDialogOptionsProps) {
  const t = useTranslator(taskBoardMessages);
  const statusOptions = useMemo(
    () => PROJECT_STATUSES.map((value) => ({ value, label: t(PROJECT_STATUS_KEY[value]) })),
    [t],
  );
  const executionOptions = useMemo(
    () => [
      { value: 'worktree', label: t('executionModeWorktree') },
      { value: 'in_place', label: t('executionModeInPlace') },
    ],
    [t],
  );
  const handleExecutionMode = usePersistCallback((next: string) => {
    if (next === 'worktree' || next === 'in_place') {
      onExecutionModeChange(next);
    }
  });
  const handleStatus = usePersistCallback((next: string) => {
    if (PROJECT_STATUSES.includes(next as ProjectStatus)) {
      onStatusChange(next as ProjectStatus);
    }
  });

  return (
    <div className={isEdit ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'grid grid-cols-1'}>
      <Field label={t('projectExecutionModeLabel')}>
        {(control) => (
          <Select
            id={control.id}
            value={executionMode}
            onValueChange={handleExecutionMode}
            options={executionOptions}
            size="sm"
          />
        )}
      </Field>
      {isEdit && (
        <Field label={t('statusLabel')}>
          {(control) => (
            <Select
              id={control.id}
              value={status}
              onValueChange={handleStatus}
              options={statusOptions}
              size="sm"
            />
          )}
        </Field>
      )}
    </div>
  );
});
