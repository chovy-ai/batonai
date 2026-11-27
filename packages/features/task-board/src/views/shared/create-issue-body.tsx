import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Input, Textarea } from '@batonai/ui/components';
import { Bot } from '@batonai/ui/icons';
import { type ChangeEvent, type KeyboardEvent, memo, type RefObject } from 'react';
import type {
  Agent,
  IssueAssigneeKind,
  IssueStatus,
  Project,
  TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import type { CreateIssueDraft } from './create-issue-draft';
import { CreateIssueMetaFields } from './create-issue-meta-fields';

export interface CreateIssueBodyProps {
  readonly titleInputRef: RefObject<HTMLInputElement | null>;
  readonly draft: CreateIssueDraft;
  readonly statuses: readonly IssueStatus[];
  readonly selectedAgent?: Agent;
  readonly agents: readonly Agent[];
  readonly projects: readonly Project[];
  readonly submitError?: string;
  readonly onPatchDraft: (patch: Partial<CreateIssueDraft>) => void;
  readonly onShortcutKeyDown: (
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => void;
}

export const CreateIssueBody = memo(function CreateIssueBody({
  titleInputRef,
  draft,
  statuses,
  selectedAgent,
  agents,
  projects,
  submitError,
  onPatchDraft,
  onShortcutKeyDown,
}: CreateIssueBodyProps) {
  const t = useTranslator(taskBoardMessages);

  const handleTitleChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) => {
    onPatchDraft({ title: e.target.value });
  });
  const handleDescriptionChange = usePersistCallback((e: ChangeEvent<HTMLTextAreaElement>) => {
    onPatchDraft({ description: e.target.value });
  });
  const handleStatusChange = usePersistCallback((status: string) => {
    onPatchDraft({ status });
  });
  const handlePriorityChange = usePersistCallback((priority: TaskPriority) => {
    onPatchDraft({ priority });
  });
  const handleAssigneeChange = usePersistCallback(
    (assigneeKind?: IssueAssigneeKind, assigneeId?: string) => {
      onPatchDraft({ assigneeKind, assigneeId });
    },
  );
  const handleProjectChange = usePersistCallback((projectId: string) => {
    onPatchDraft({ projectId });
  });

  return (
    <>
      <div className="px-5 pt-1 text-title font-semibold">
        <Input
          ref={titleInputRef}
          appearance="plain"
          size="lg"
          value={draft.title}
          onChange={handleTitleChange}
          placeholder={t('issueTitlePlaceholder')}
          aria-label={t('issueTitleLabel')}
          onKeyDown={onShortcutKeyDown}
        />
      </div>

      <div className="px-5 pb-2 text-body">
        <Textarea
          variant="plain"
          value={draft.description}
          onChange={handleDescriptionChange}
          placeholder={t('descriptionPlaceholder')}
          aria-label={t('issueDescriptionLabel')}
          rows={4}
          onKeyDown={onShortcutKeyDown}
        />
      </div>

      {draft.assigneeKind === 'agent' && draft.assigneeId && (
        <div
          aria-live="polite"
          className="flex items-center gap-1.5 px-5 pb-1 text-task-meta text-muted-foreground"
        >
          <Bot size={14} aria-hidden="true" className="shrink-0 text-accent-subtle" />
          <span className="truncate">
            {selectedAgent
              ? t('createRunHint', { name: selectedAgent.name })
              : t('createRunHintGeneric')}
          </span>
        </div>
      )}

      <CreateIssueMetaFields
        status={draft.status}
        statuses={statuses}
        onStatusChange={handleStatusChange}
        priority={draft.priority}
        onPriorityChange={handlePriorityChange}
        assigneeKind={draft.assigneeKind}
        assigneeId={draft.assigneeId}
        agents={agents}
        onAssigneeChange={handleAssigneeChange}
        projectId={draft.projectId}
        projects={projects}
        onProjectChange={handleProjectChange}
      />

      {submitError && (
        <p role="alert" className="px-5 pb-2 text-caption text-destructive">
          {submitError}
        </p>
      )}
    </>
  );
});
