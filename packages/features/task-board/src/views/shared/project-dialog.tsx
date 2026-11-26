import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Dialog, Field, Input, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ITaskBoardService,
  type Project,
  type ProjectExecutionMode,
  type ProjectStatus,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { ProjectDialogOptions } from './project-dialog-options';
import { pickProjectDirectory, saveProjectForm } from './project-dialog-save';
import { ProjectDirectoryField } from './project-directory-field';

export interface ProjectDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly project?: Project;
  readonly onSaved?: (project: Project) => void;
}

export const ProjectDialog = observer(function ProjectDialog({
  open,
  onOpenChange,
  project,
  onSaved,
}: ProjectDialogProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const isEdit = Boolean(project);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [directoryPath, setDirectoryPath] = useState('');
  const [executionMode, setExecutionMode] = useState<ProjectExecutionMode>('worktree');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const initializedKeyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = undefined;
      return;
    }
    const key = project?.projectId ?? '__new__';
    if (initializedKeyRef.current === key) {
      return;
    }
    initializedKeyRef.current = key;
    setTitle(project?.title ?? '');
    setDescription(project?.description ?? '');
    setStatus(project?.status ?? 'active');
    setDirectoryPath(project?.resources[0]?.path ?? '');
    setExecutionMode(project?.resources[0]?.executionMode ?? 'worktree');
    setSubmitError(undefined);
  }, [open, project]);

  const handleCancel = usePersistCallback(() => onOpenChange(false));
  const handleTitleChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) =>
    setTitle(e.target.value),
  );
  const handleDescriptionChange = usePersistCallback((e: ChangeEvent<HTMLTextAreaElement>) =>
    setDescription(e.target.value),
  );
  const handleDirectoryChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) =>
    setDirectoryPath(e.target.value),
  );

  const handleChooseDirectoryClick = usePersistCallback(() => {
    void pickProjectDirectory(service).then((picked) => {
      if (!picked) {
        return;
      }
      setDirectoryPath(picked.path);
      if (!title.trim() && picked.folderName) {
        setTitle(picked.folderName);
      }
      if (picked.recommendedExecutionMode) {
        setExecutionMode(picked.recommendedExecutionMode);
      }
    });
  });

  const handleSubmitClick = usePersistCallback(() => {
    if (!title.trim() || submitting) {
      return;
    }
    setSubmitting(true);
    setSubmitError(undefined);
    void saveProjectForm(
      service,
      { title, description, status, directoryPath, executionMode },
      project,
    )
      .then((saved) => {
        onOpenChange(false);
        onSaved?.(saved);
      })
      .catch((error: unknown) => {
        setSubmitError(service.describeError(error).message);
      })
      .finally(() => {
        setSubmitting(false);
      });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? t('editProject') : t('newProject')}
      width="default"
      busy={submitting}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" disabled={submitting} onClick={handleCancel}>
            {t('cancel')}
          </Button>
          <Button
            variant="default"
            disabled={!title.trim() || submitting}
            onClick={handleSubmitClick}
          >
            {submitting ? t('creating') : isEdit ? t('save') : t('create')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('projectTitleLabel')}>
          {(control) => (
            <Input
              {...control}
              value={title}
              onChange={handleTitleChange}
              placeholder={t('projectTitlePlaceholder')}
            />
          )}
        </Field>
        <Field label={t('projectDescriptionLabel')} optional>
          {(control) => (
            <Textarea
              {...control}
              value={description}
              onChange={handleDescriptionChange}
              rows={3}
            />
          )}
        </Field>
        <ProjectDirectoryField
          value={directoryPath}
          onChange={handleDirectoryChange}
          onChoose={handleChooseDirectoryClick}
        />
        <ProjectDialogOptions
          isEdit={isEdit}
          executionMode={executionMode}
          onExecutionModeChange={setExecutionMode}
          status={status}
          onStatusChange={setStatus}
        />
        {submitError && (
          <p role="alert" className="text-caption text-destructive">
            {submitError}
          </p>
        )}
      </div>
    </Dialog>
  );
});
