import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Dialog } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { type Issue, ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueBody } from './create-issue-body';
import {
  type CreateIssueDraft,
  clearCreateIssueDraft,
  resolveCreateIssueInitialState,
  writeCreateIssueDraft,
} from './create-issue-draft';
import { CreateIssueFooter } from './create-issue-footer';
import { CreateIssueHeader } from './create-issue-header';
import { NO_PROJECT_VALUE } from './create-issue-meta-fields';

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

  const [draft, setDraft] = useState<CreateIssueDraft>(() =>
    resolveCreateIssueInitialState(
      board.visibleStatuses,
      board.projectId,
      NO_PROJECT_VALUE,
      defaultProjectId,
      defaultStatus,
    ),
  );
  const [createAnother, setCreateAnother] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const initializedRef = useRef(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || initializedRef.current) {
      if (!open) {
        initializedRef.current = false;
      }
      return;
    }
    initializedRef.current = true;
    const { restored, ...nextDraft } = resolveCreateIssueInitialState(
      board.visibleStatuses,
      board.projectId,
      NO_PROJECT_VALUE,
      defaultProjectId,
      defaultStatus,
    );
    setDraft(nextDraft);
    setRestoredDraft(restored);
    setSubmitError(undefined);
  }, [board.projectId, board.visibleStatuses, defaultProjectId, defaultStatus, open]);

  useEffect(() => {
    if (open && initializedRef.current) {
      writeCreateIssueDraft(draft);
    }
  }, [draft, open]);

  const handleCancel = usePersistCallback(() => onOpenChange(false));
  const handlePatchDraft = usePersistCallback((patch: Partial<CreateIssueDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  });

  const handleSubmit = usePersistCallback(async () => {
    const trimmed = draft.title.trim();
    if (!trimmed || submitting) {
      return;
    }
    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const created = await service.createIssue({
        title: trimmed,
        description: draft.description.trim() || undefined,
        status: draft.status,
        priority: draft.priority,
        projectId: draft.projectId === NO_PROJECT_VALUE ? undefined : draft.projectId,
        assigneeKind: draft.assigneeKind,
        assigneeId: draft.assigneeId,
      });
      clearCreateIssueDraft();
      setRestoredDraft(false);
      if (createAnother) {
        setDraft((prev) => ({ ...prev, title: '', description: '' }));
        titleInputRef.current?.focus();
      } else {
        onOpenChange(false);
      }
      onCreated?.(created);
    } catch (error) {
      setSubmitError(service.describeError(error).message);
    } finally {
      setSubmitting(false);
    }
  });

  const handleSubmitClick = usePersistCallback(() => void handleSubmit());
  const handleShortcutKeyDown = usePersistCallback(
    (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        void handleSubmit();
      }
    },
  );

  const selectedProject =
    draft.projectId && draft.projectId !== NO_PROJECT_VALUE
      ? projects.projects.get(draft.projectId)
      : undefined;
  const selectedAgent =
    draft.assigneeKind === 'agent' && draft.assigneeId
      ? board.agents.get(draft.assigneeId)
      : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('createIssueTitle')}
      width="wide"
      hideHeader
      padding="none"
      busy={submitting}
    >
      <div className="flex flex-col">
        <CreateIssueHeader
          project={selectedProject}
          restoredDraft={restoredDraft}
          submitting={submitting}
          onClose={handleCancel}
        />
        <CreateIssueBody
          titleInputRef={titleInputRef}
          draft={draft}
          statuses={board.visibleStatuses}
          selectedAgent={selectedAgent}
          agents={board.orderedAgents}
          projects={projects.activeProjects}
          submitError={submitError}
          onPatchDraft={handlePatchDraft}
          onShortcutKeyDown={handleShortcutKeyDown}
        />
        <CreateIssueFooter
          createAnother={createAnother}
          onCreateAnotherChange={setCreateAnother}
          canSubmit={Boolean(draft.title.trim())}
          submitting={submitting}
          onCancel={handleCancel}
          onSubmit={handleSubmitClick}
        />
      </div>
    </Dialog>
  );
});
