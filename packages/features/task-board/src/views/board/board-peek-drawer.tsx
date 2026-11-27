import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { KanbanPreviewPanel, Separator, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { ITaskBoardService, type UpdateIssuePatch } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueCommentComposer } from '../shared/issue-comment-composer';
import { IssueCommentsSection } from '../shared/issue-comments-section';
import { IssueDescriptionSection } from '../shared/issue-description-section';
import { IssueExecutionStream } from '../shared/issue-execution-stream';
import { formatIssueIdentifier } from '../shared/issue-format';
import { IssuePropertyPanel } from '../shared/issue-property-panel';
import { IssueWorktreeSection } from '../shared/issue-worktree-section';
import { BoardPeekActions } from './board-peek-actions';

export interface BoardPeekDrawerProps {
  readonly issueId: string;
  readonly onOpenFullPage: (issueId: string) => void;
  readonly onClose: () => void;
}

const EMPTY_LIST: readonly never[] = [];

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
  const handleSaveDescription = usePersistCallback((description: string) =>
    service.updateIssue(issueId, { description }).then(() => undefined),
  );
  const handleRun = usePersistCallback(() => {
    void service.runIssue(issueId);
  });
  const handleRerun = usePersistCallback(() => {
    void service.rerunIssue(issueId);
  });
  const handleStopTask = usePersistCallback((taskId: string) => {
    void service.cancelIssueTask(issueId, taskId);
  });
  const handleOpenWorktree = usePersistCallback(() => service.openIssueWorktree(issueId));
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
  const composerPlaceholder = assignedAgent
    ? t('commentPlaceholderPeek', { name: assignedAgent.name })
    : t('commentPlaceholder');

  return (
    <KanbanPreviewPanel
      size="compact"
      title={issue.title}
      identifier={formatIssueIdentifier(issue)}
      position={position}
      total={total}
      openLabel={t('openFullPage')}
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
          submitting={detail?.commentSubmitting}
          placeholder={composerPlaceholder}
          assignedAgentName={assignedAgent?.name}
          onSubmit={handleAddComment}
        />
      }
    >
      <div className="mt-2.25 flex flex-col gap-3">
        <IssueWorktreeSection
          branchName={detail?.worktree?.branchName || issue.branchName}
          worktreePath={detail?.worktree?.worktreePath || issue.worktreePath}
          worktree={detail?.worktree}
          removing={detail?.worktreeRemoving}
          variant="compact"
          opening={detail?.worktreeOpening}
          openError={detail?.worktreeOpenError}
          onOpen={handleOpenWorktree}
        />

        <IssueDescriptionSection
          key={issue.issueId}
          description={issue.description}
          rows={4}
          hideHeader
          compact
          onSave={handleSaveDescription}
        />

        <Separator tone="subtle" />

        <div className="-mt-0.75 flex flex-col gap-2">
          <h3 className="text-task-body leading-4 font-semibold text-foreground">
            {t('liveExecutionAndComments')}
          </h3>

          <IssueExecutionStream
            issueId={issue.issueId}
            tasks={detail?.tasks ?? EMPTY_LIST}
            activeTask={detail?.activeTask}
            latestTask={detail?.latestTask}
            agents={board.agents}
            hasAgentAssignee={issue.assigneeKind === 'agent' && Boolean(issue.assigneeId)}
            runningAction={detail?.runningAction ?? false}
            variant="peek"
            onRun={handleRun}
            onRerun={handleRerun}
            onStop={handleStopTask}
          />

          <div className="pt-1.5">
            <IssueCommentsSection
              comments={detail?.orderedComments ?? EMPTY_LIST}
              agents={board.agents}
              compact
              hideHeading
            />
          </div>
        </div>
      </div>
    </KanbanPreviewPanel>
  );
});
