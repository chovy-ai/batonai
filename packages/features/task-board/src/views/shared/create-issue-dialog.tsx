import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Dialog, Field, Input, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import {
  type Issue,
  type IssueAssigneeKind,
  ITaskBoardService,
  type TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueMetaFields, NO_PROJECT_VALUE } from './create-issue-meta-fields';

export interface CreateIssueDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly defaultProjectId?: string;
  readonly defaultStatus?: string;
  readonly onCreated?: (issue: Issue) => void;
}

export const CreateIssueDialog = observer(function CreateIssueDialog({
  open,
  onOpenChange,
  defaultProjectId,
  defaultStatus,
  onCreated,
}: CreateIssueDialogProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board, projects } = service;

  const fallbackStatus =
    defaultStatus ??
    board.visibleStatuses.find((item) => item.key === 'todo')?.key ??
    board.visibleStatuses.find((item) => item.category === 'unstarted')?.key ??
    board.visibleStatuses[0]?.key ??
    'todo';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(fallbackStatus);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assigneeKind, setAssigneeKind] = useState<IssueAssigneeKind | undefined>();
  const [assigneeId, setAssigneeId] = useState<string | undefined>();
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? NO_PROJECT_VALUE);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      initializedRef.current = false;
      return;
    }
    if (initializedRef.current) {
      return;
    }
    initializedRef.current = true;
    setTitle('');
    setDescription('');
    setStatus(fallbackStatus);
    setPriority('medium');
    setAssigneeKind(undefined);
    setAssigneeId(undefined);
    setProjectId(
      defaultProjectId ?? (board.projectId === 'all' ? NO_PROJECT_VALUE : board.projectId),
    );
    setSubmitError(undefined);
  }, [board.projectId, defaultProjectId, fallbackStatus, open]);

  const handleAssigneeChange = usePersistCallback((kind?: IssueAssigneeKind, id?: string) => {
    setAssigneeKind(kind);
    setAssigneeId(id);
  });

  const handleCancel = usePersistCallback(() => {
    onOpenChange(false);
  });

  const handleSubmit = usePersistCallback(async () => {
    const trimmed = title.trim();
    if (!trimmed || submitting) {
      return;
    }
    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const created = await service.createIssue({
        title: trimmed,
        description: description.trim() || undefined,
        status,
        priority,
        projectId: projectId === NO_PROJECT_VALUE ? undefined : projectId,
        assigneeKind,
        assigneeId,
      });
      onOpenChange(false);
      onCreated?.(created);
    } catch (error) {
      setSubmitError(service.describeError(error).message);
    } finally {
      setSubmitting(false);
    }
  });

  const handleSubmitClick = usePersistCallback(() => {
    void handleSubmit();
  });

  const handleTitleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setTitle(event.target.value);
  });

  const handleTitleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void handleSubmit();
    }
  });

  const handleDescriptionChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDescription(event.target.value);
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('createIssueTitle')}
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
            {submitting ? t('creating') : t('create')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('issueTitleLabel')}>
          {(control) => (
            <Input
              {...control}
              value={title}
              onChange={handleTitleChange}
              placeholder={t('issueTitlePlaceholder')}
              onKeyDown={handleTitleKeyDown}
            />
          )}
        </Field>

        <Field label={t('issueDescriptionLabel')} optional>
          {(control) => (
            <Textarea
              {...control}
              value={description}
              onChange={handleDescriptionChange}
              placeholder={t('descriptionPlaceholder')}
              rows={4}
            />
          )}
        </Field>

        <CreateIssueMetaFields
          status={status}
          statuses={board.visibleStatuses}
          onStatusChange={setStatus}
          priority={priority}
          onPriorityChange={setPriority}
          assigneeKind={assigneeKind}
          assigneeId={assigneeId}
          agents={board.orderedAgents}
          onAssigneeChange={handleAssigneeChange}
          projectId={projectId}
          projects={projects.activeProjects}
          onProjectChange={setProjectId}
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
