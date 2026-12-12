import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Textarea } from '@batonai/ui/components';
import { type ChangeEvent, memo } from 'react';
import type { IssueAssigneeKind } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import type { CreateIssueBodyProps } from './create-issue-body';
import { CreateIssueMetaFields } from './create-issue-meta-fields';
import { IssueAssigneeSelect } from './issue-assignee-select';

export const CreateIssueAgentBody = memo(function CreateIssueAgentBody({
  draft,
  agents,
  projects,
  statuses,
  labels,
  onPatchDraft,
  onShortcutKeyDown,
}: CreateIssueBodyProps) {
  const t = useTranslator(taskBoardMessages);
  const prompt = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) =>
    onPatchDraft({ agentPrompt: event.target.value }),
  );
  const assignee = usePersistCallback((assigneeKind?: IssueAssigneeKind, assigneeId?: string) =>
    onPatchDraft({ assigneeKind, assigneeId }),
  );

  return (
    <div className="flex h-54 shrink-0 flex-col motion-safe:animate-reply">
      <div className="flex h-10.5 items-center gap-2 px-5 text-task-property text-muted-foreground">
        <span className="w-16 shrink-0 translate-y-px whitespace-nowrap">{t('createdBy')}</span>
        <IssueAssigneeSelect
          agents={agents}
          assigneeKind={draft.assigneeKind}
          assigneeId={draft.assigneeId}
          onChange={assignee}
          appearance="actor"
        />
      </div>
      <div className="flex-1 px-5">
        <Textarea
          variant="task-prompt"
          rows={2}
          value={draft.agentPrompt ?? ''}
          onChange={prompt}
          placeholder={t('agentCreatePlaceholder')}
          aria-label={t('agentCreatePlaceholder')}
          onKeyDown={onShortcutKeyDown}
        />
      </div>
      <p role="status" className="px-5 pb-7 text-caption text-muted-foreground">
        {t('agentCreateUnavailable')}
      </p>
      <CreateIssueMetaFields
        agentMode
        draft={draft}
        statuses={statuses}
        agents={agents}
        projects={projects}
        labels={labels}
        onPatchDraft={onPatchDraft}
      />
    </div>
  );
});
