import { usePersistCallback } from '@batonai/ui';
import { memo, useMemo } from 'react';
import type {
  Agent,
  IssueAssigneeKind,
  IssueLabel,
  IssueStatus,
  Project,
  TaskPriority,
  UpdateIssuePatch,
} from '../../task-board/task-board.interface';
import type { CreateIssueDraft } from './create-issue-draft';
import { CreateIssueProjectSelect } from './create-issue-project-select';
import { IssueAssigneeSelect } from './issue-assignee-select';
import { IssueDateProperties } from './issue-date-properties';
import { IssueLabelsField } from './issue-labels-field';
import { IssuePrioritySelect } from './issue-priority-select';
import { IssueStatusSelect } from './issue-status-select';

export { NO_PROJECT_VALUE } from './create-issue-project-select';

export const CreateIssueMetaFields = memo(function CreateIssueMetaFields({
  draft,
  statuses,
  agents,
  projects,
  labels,
  agentMode = false,
  onPatchDraft,
}: {
  readonly draft: CreateIssueDraft;
  readonly statuses: readonly IssueStatus[];
  readonly agents: readonly Agent[];
  readonly projects: readonly Project[];
  readonly labels: readonly IssueLabel[];
  readonly agentMode?: boolean;
  readonly onPatchDraft: (patch: Partial<CreateIssueDraft>) => void;
}) {
  const status = usePersistCallback((status: string) => onPatchDraft({ status }));
  const priority = usePersistCallback((priority: TaskPriority) => onPatchDraft({ priority }));
  const project = usePersistCallback((projectId: string) => onPatchDraft({ projectId }));
  const assignee = usePersistCallback((assigneeKind?: IssueAssigneeKind, assigneeId?: string) =>
    onPatchDraft({ assigneeKind, assigneeId }),
  );
  const setLabels = usePersistCallback((labelIds: readonly string[]) => onPatchDraft({ labelIds }));
  const dates = usePersistCallback((patch: UpdateIssuePatch) => {
    onPatchDraft({
      startAt: patch.clearStartAt ? undefined : (patch.startAt ?? draft.startAt),
      dueAt: patch.clearDueAt ? undefined : (patch.dueAt ?? draft.dueAt),
    });
  });
  const selectedLabels = useMemo(
    () =>
      (draft.labelIds ?? []).flatMap((id) => {
        const label = labels.find((item) => item.labelId === id);
        return label ? [label] : [];
      }),
    [labels, draft.labelIds],
  );
  const projectControl = (
    <CreateIssueProjectSelect
      projectId={draft.projectId}
      projects={projects}
      onProjectChange={project}
    />
  );
  return (
    <div className="flex flex-wrap items-center gap-1.75 px-5 pt-2 pb-6">
      {!agentMode && (
        <IssueStatusSelect
          value={draft.status}
          statuses={statuses}
          onChange={status}
          size="sm"
          appearance="pill"
        />
      )}
      {agentMode && projectControl}
      <IssuePrioritySelect value={draft.priority} onChange={priority} size="sm" appearance="pill" />
      {!agentMode && (
        <>
          <IssueAssigneeSelect
            assigneeKind={draft.assigneeKind}
            assigneeId={draft.assigneeId}
            agents={agents}
            onChange={assignee}
            size="sm"
            appearance="pill"
          />
          <IssueLabelsField
            labels={selectedLabels}
            availableLabels={labels}
            onSetLabels={setLabels}
            appearance="pill"
          />
          {projectControl}
        </>
      )}
      <IssueDateProperties compact startAt={draft.startAt} dueAt={draft.dueAt} onUpdate={dates} />
    </div>
  );
});
