import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DatePicker, Popover } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService, type Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { formatDateRange } from '../shared/issue-format';

export const ProjectTargetField = observer(function ProjectTargetField({
  project,
}: {
  readonly project: Project;
}) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const start = usePersistCallback((value?: Date) => {
    void service.updateProject(
      project.projectId,
      value ? { startAt: value.toISOString() } : { clearStartAt: true },
    );
  });
  const due = usePersistCallback((value?: Date) => {
    void service.updateProject(
      project.projectId,
      value ? { dueAt: value.toISOString() } : { clearDueAt: true },
    );
  });
  return (
    <Popover
      label={t('targetLabel')}
      align="end"
      trigger={
        <Button size="property-inline" variant="ghost">
          <span className="font-mono text-caption font-normal text-subtle-foreground">
            {formatDateRange(project.startAt, project.dueAt) || '—'}
          </span>
        </Button>
      }
    >
      <div className="grid w-64 grid-cols-2 items-center gap-2 text-caption">
        <span>{t('startLabel')}</span>
        <DatePicker
          label={t('startLabel')}
          value={project.startAt ? new Date(project.startAt) : undefined}
          onValueChange={start}
          size="sm"
          clearable
        />
        <span>{t('dueLabel')}</span>
        <DatePicker
          label={t('dueLabel')}
          value={project.dueAt ? new Date(project.dueAt) : undefined}
          onValueChange={due}
          size="sm"
          clearable
        />
      </div>
    </Popover>
  );
});
