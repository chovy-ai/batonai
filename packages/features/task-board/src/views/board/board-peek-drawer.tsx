import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { KanbanPreviewPanel, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { ITaskBoardService, type UpdateIssuePatch } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueCommentComposer } from '../shared/issue-comment-composer';
import { formatIssueIdentifier } from '../shared/issue-format';
import { IssuePropertyPanel } from '../shared/issue-property-panel';
import { BoardPeekActions } from './board-peek-actions';
import { BoardPeekBody } from './board-peek-body';

export interface BoardPeekDrawerProps {
  readonly issueId: string;
  readonly onOpenFullPage: (issueId: string) => void;
  readonly onClose: () => void;
}

export const BoardPeekDrawer = observer(function BoardPeekDrawer({
  issueId,
  onOpenFullPage,
  onClose,
}: BoardPeekDrawerProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board, projects } = service;

  useEffect(() => {
    const hold = service.openIssue(issueId);
    service.markIssueRead(issueId);
    return () => hold.dispose();
  }, [issueId, service]);

  const detail = service.issueDetail(issueId);
  const issue = detail?.issue ?? board.issues.get(issueId);
  const orderedIssues = board.peekIssues;
  const idx = orderedIssues.findIndex((item) => item.issueId === issueId);
  const position = idx >= 0 ? idx + 1 : 1;
  const total = Math.max(orderedIssues.length, 1);

  const handleNavigate = usePersistCallback((dir: 'previous' | 'next') => {
    service.navigatePeek(dir);
  });
  const handleOpen = usePersistCallback(() => {
    onOpenFullPage(issueId);
  });
  const handleUpdate = usePersistCallback((patch: UpdateIssuePatch) => {
    void service.updateIssue(issueId, patch);
  });
  const handleSetLabels = usePersistCallback((labelIds: readonly string[]) => {
    void service.setIssueLabels(issueId, labelIds);
  });
  const handleAddComment = usePersistCallback((content: string) =>
    service.addComment({ issueId, content }).then(() => undefined),
  );

  if (!issue) {
    return (
      <KanbanPreviewPanel
        size="compact"
        title={t('loadingBoard')}
        identifier=""
        position={position}
        total={total}
        onNavigate={handleNavigate}
        onClose={onClose}
      >
        <div className="flex items-center gap-2 py-6 text-caption text-muted-foreground">
          <Spinner size="sm" />
          <span>{t('loadingBoard')}</span>
        </div>
      </KanbanPreviewPanel>
    );
  }

  const assignedAgent =
    issue.assigneeKind === 'agent' && issue.assigneeId
      ? board.agents.get(issue.assigneeId)
      : undefined;
  const composerPlaceholder = t('peekCommentPlaceholder');

  return (
    <KanbanPreviewPanel
      size="compact"
      title={issue.title}
      identifier={formatIssueIdentifier(issue)}
      position={position}
      total={total}
      projectLabel={issue.projectId ? projects.projects.get(issue.projectId)?.title : undefined}
      actions={<BoardPeekActions issue={issue} activeTask={detail?.activeTask} onClose={onClose} />}
      onNavigate={handleNavigate}
      onOpen={handleOpen}
      onClose={onClose}
      properties={
        <IssuePropertyPanel
          issue={issue}
          statuses={board.visibleStatuses}
          agents={board.orderedAgents}
          projects={projects.activeProjects}
          availableLabels={board.availableLabels}
          saving={detail?.saving}
          layout="inline"
          onUpdate={handleUpdate}
          onSetLabels={handleSetLabels}
        />
      }
      footer={
        <IssueCommentComposer
          size="md"
          submitting={detail?.commentSubmitting}
          placeholder={composerPlaceholder}
          assignedAgentName={assignedAgent?.name}
          assignedAgentProvider={assignedAgent?.provider}
          running={Boolean(detail?.activeTask)}
          onSubmit={handleAddComment}
        />
      }
    >
      <BoardPeekBody issue={issue} />
    </KanbanPreviewPanel>
  );
});
