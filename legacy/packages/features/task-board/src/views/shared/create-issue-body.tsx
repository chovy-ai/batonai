import { usePersistCallback, useTranslator } from '@batonai/ui';
import { CreateRunHint, Input, Textarea } from '@batonai/ui/components';
import { type ChangeEvent, type KeyboardEvent, memo, type RefObject } from 'react';
import type {
  Agent,
  IssueLabel,
  IssueStatus,
  Project,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import type { CreateIssueDraft } from './create-issue-draft';
import { CreateIssueMetaFields } from './create-issue-meta-fields';

export interface CreateIssueBodyProps {
  readonly titleInputRef: RefObject<HTMLInputElement | null>;
  readonly draft: CreateIssueDraft;
  readonly statuses: readonly IssueStatus[];
  readonly selectedAgent?: Agent;
  readonly agents: readonly Agent[];
  readonly projects: readonly Project[];
  readonly labels: readonly IssueLabel[];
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
  labels,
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

  return (
    <div className="flex h-66 shrink-0 flex-col motion-safe:animate-reply">
      <div className="px-5 pt-2.5 text-title font-semibold">
        <Input
          ref={titleInputRef}
          appearance="task-title"
          size="default"
          value={draft.title}
          onChange={handleTitleChange}
          placeholder={t('issueTitlePlaceholder')}
          aria-label={t('issueTitleLabel')}
          onKeyDown={onShortcutKeyDown}
        />
      </div>

      <div className="flex-1 px-5 pt-px text-body">
        <Textarea
          variant="task-description"
          value={draft.description}
          onChange={handleDescriptionChange}
          placeholder={t('descriptionPlaceholder')}
          aria-label={t('issueDescriptionLabel')}
          rows={2}
          onKeyDown={onShortcutKeyDown}
        />
        <p className="mt-2 text-caption text-muted-foreground">{t('createDescriptionHint')}</p>
      </div>

      <div className="px-5">
        <CreateRunHint
          visible={
            draft.status !== 'backlog' &&
            draft.assigneeKind === 'agent' &&
            Boolean(draft.assigneeId)
          }
          icon={<AgentProviderIcon provider={selectedAgent?.provider} size={14} />}
        >
          {selectedAgent
            ? t('createRunHint', { name: selectedAgent.name })
            : t('createRunHintGeneric')}
        </CreateRunHint>
      </div>

      <CreateIssueMetaFields
        draft={draft}
        statuses={statuses}
        agents={agents}
        projects={projects}
        labels={labels}
        onPatchDraft={onPatchDraft}
      />

      {submitError && (
        <p role="alert" className="px-5 pb-2 text-caption text-destructive">
          {submitError}
        </p>
      )}
    </div>
  );
});
