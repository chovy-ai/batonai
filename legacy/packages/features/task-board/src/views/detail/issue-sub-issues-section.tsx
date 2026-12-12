import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type KeyboardEvent, useMemo, useState } from 'react';
import type { Agent, Issue, IssueStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueSubIssueRow } from './issue-sub-issue-row';
import { IssueSubIssuesHeader } from './issue-sub-issues-header';

export interface IssueSubIssuesSectionProps {
  readonly compact?: boolean;
  readonly parentIssue?: Pick<Issue, 'number'>;
  readonly subIssues: readonly Issue[];
  readonly statuses: readonly IssueStatus[];
  readonly agents?: ReadonlyMap<string, Agent>;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onCreateSubIssue: (title: string) => Promise<void> | void;
  readonly onToggleStatus?: (issue: Issue, nextStatus: string) => void;
}

export const IssueSubIssuesSection = observer(function IssueSubIssuesSection({
  compact = false,
  parentIssue,
  subIssues,
  statuses,
  agents,
  onOpenIssue,
  onCreateSubIssue,
  onToggleStatus,
}: IssueSubIssuesSectionProps) {
  const t = useTranslator(taskBoardMessages);
  const [expanded, setExpanded] = useState(!compact);
  const [showCompleted, setShowCompleted] = useState(true);
  const toggleExpanded = usePersistCallback(() => setExpanded((value) => !value));
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const statusByKey = useMemo(
    () => new Map(statuses.map((status) => [status.key, status])),
    [statuses],
  );
  const doneKey = useMemo(
    () => statuses.find((status) => status.category === 'done')?.key ?? 'done',
    [statuses],
  );
  const todoKey = useMemo(
    () => statuses.find((status) => status.category === 'unstarted')?.key ?? 'todo',
    [statuses],
  );

  const completedCount = subIssues.filter((item) => {
    const category = statusByKey.get(item.status)?.category;
    return category === 'done' || item.status === 'done';
  }).length;

  const handleToggleAdding = usePersistCallback(() => {
    setExpanded(true);
    setAdding((prev) => !prev);
  });

  const handleCancelAdd = usePersistCallback(() => {
    setAdding(false);
    setDraft('');
  });

  const handleDraftChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value);
  });

  const handleCreate = usePersistCallback(async () => {
    const title = draft.trim();
    if (!title || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      await onCreateSubIssue(title);
      setDraft('');
      setAdding(false);
    } finally {
      setSubmitting(false);
    }
  });

  const handleCreateClick = usePersistCallback(() => {
    void handleCreate();
  });

  const handleDraftKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleCreate();
    } else if (event.key === 'Escape') {
      setAdding(false);
      setDraft('');
    }
  });

  return (
    <section id={`subissues-${parentIssue?.number}`} className="flex flex-col gap-1">
      <IssueSubIssuesHeader
        compact={compact}
        expanded={expanded}
        completedCount={completedCount}
        total={subIssues.length}
        showCompleted={showCompleted}
        onToggle={toggleExpanded}
        onShowCompleted={setShowCompleted}
        onAdd={handleToggleAdding}
      />

      {adding && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              value={draft}
              onChange={handleDraftChange}
              placeholder={t('subIssuePlaceholder')}
              aria-label={t('addSubIssue')}
              disabled={submitting}
              onKeyDown={handleDraftKeyDown}
            />
          </div>
          <Button size="sm" disabled={!draft.trim() || submitting} onClick={handleCreateClick}>
            {t('create')}
          </Button>
          <Button size="sm" variant="ghost" onClick={handleCancelAdd}>
            {t('cancel')}
          </Button>
        </div>
      )}

      {expanded &&
        (subIssues.length === 0 ? (
          !adding ? (
            <p className="text-caption text-muted-foreground">{t('noSubIssues')}</p>
          ) : null
        ) : (
          <ul className="overflow-hidden rounded-lg ring-shadow bg-attachment">
            {subIssues.map(
              (sub, index) =>
                (showCompleted || statusByKey.get(sub.status)?.category !== 'done') && (
                  <IssueSubIssueRow
                    key={sub.issueId}
                    subIssue={sub}
                    parentIssue={parentIssue}
                    index={index}
                    status={statusByKey.get(sub.status)}
                    agent={
                      sub.assigneeKind === 'agent' && sub.assigneeId
                        ? agents?.get(sub.assigneeId)
                        : undefined
                    }
                    doneKey={doneKey}
                    todoKey={todoKey}
                    onOpenIssue={onOpenIssue}
                    onToggleStatus={onToggleStatus}
                  />
                ),
            )}
          </ul>
        ))}
    </section>
  );
});
