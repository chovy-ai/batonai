import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Dialog, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { type Issue, ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueAgentBody } from './create-issue-agent-body';
import { CreateIssueAttachments } from './create-issue-attachments';
import { CreateIssueBody } from './create-issue-body';
import {
  type CreateIssueDraft,
  clearCreateIssueDraft,
  resolveCreateIssueInitialState,
  writeCreateIssueDraft,
} from './create-issue-draft';
import { CreateIssueFileDropZone } from './create-issue-file-drop-zone';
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
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = usePersistCallback(() => setExpanded((value) => !value));
  const [mode, setMode] = useState<'manual' | 'agent'>('manual');
  const switchMode = usePersistCallback(() =>
    setMode((value) => (value === 'manual' ? 'agent' : 'manual')),
  );
  const [createAnother, setCreateAnother] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const initializedRef = useRef(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const focusTitle = usePersistCallback((event: Event) => {
    event.preventDefault();
    titleInputRef.current?.focus({ preventScroll: true });
  });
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
    if (!trimmed || submitting || service.createFiles.pendingCount > 0 || mode === 'agent') {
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
        labelIds: draft.labelIds,
        startAt: draft.startAt,
        dueAt: draft.dueAt,
        fileIds: service.createFiles.files.map((file) => file.fileId),
      });
      clearCreateIssueDraft();
      service.clearCreateFiles();
      setRestoredDraft(false);
      toast.success(t('issueCreatedToast', { number: created.number, title: created.title }));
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

  const selectedProject = projects.projects.get(draft.projectId);
  const selectedAgent =
    draft.assigneeKind === 'agent' && draft.assigneeId
      ? board.agents.get(draft.assigneeId)
      : undefined;

  const Body = mode === 'manual' ? CreateIssueBody : CreateIssueAgentBody;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('createIssueTitle')}
      width={expanded ? 'viewport' : mode === 'manual' ? 'create-manual' : 'create-agent'}
      backdrop="task"
      hideHeader
      padding="none"
      busy={submitting}
      onOpenAutoFocus={focusTitle}
    >
      <CreateIssueFileDropZone disabled={submitting}>
        <CreateIssueHeader
          project={selectedProject}
          mode={mode}
          restoredDraft={restoredDraft}
          submitting={submitting}
          onClose={handleCancel}
          onToggleExpanded={toggleExpanded}
        />
        <div
          data-slot="create-issue-body"
          className="baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <Body
            titleInputRef={titleInputRef}
            draft={draft}
            statuses={board.visibleStatuses}
            selectedAgent={selectedAgent}
            agents={board.orderedAgents}
            labels={board.availableLabels}
            projects={projects.activeProjects}
            submitError={submitError}
            onPatchDraft={handlePatchDraft}
            onShortcutKeyDown={handleShortcutKeyDown}
          />
          <CreateIssueAttachments disabled={submitting} />
        </div>
        <CreateIssueFooter
          createAnother={createAnother}
          onCreateAnotherChange={setCreateAnother}
          canSubmit={Boolean(draft.title.trim()) && service.createFiles.pendingCount === 0}
          submitting={submitting}
          mode={mode}
          onSwitchMode={switchMode}
          onSubmit={handleSubmitClick}
        />
      </CreateIssueFileDropZone>
    </Dialog>
  );
});
