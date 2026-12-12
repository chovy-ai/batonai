import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Separator } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type Issue, ITaskBoardService } from '../../task-board/task-board.interface';
import { IssueSubIssuesSection } from '../detail/issue-sub-issues-section';
import { IssueActivitySection } from '../shared/issue-activity-section';
import { IssueDescriptionSection } from '../shared/issue-description-section';

interface BoardPeekBodyProps {
  readonly issue: Issue;
}
const EMPTY_LIST: readonly never[] = [];

export const BoardPeekBody = observer(function BoardPeekBody({ issue }: BoardPeekBodyProps) {
  const service = useService(ITaskBoardService);
  const detail = service.issueDetail(issue.issueId);
  const saveDescription = usePersistCallback((description: string) =>
    service.updateIssue(issue.issueId, { description }).then(() => undefined),
  );
  const open = usePersistCallback((issueId: string) => service.openPeek(issueId));
  const create = usePersistCallback((title: string) =>
    service.createSubIssue(issue.issueId, { title }).then(() => undefined),
  );
  const toggle = usePersistCallback((sub: Issue, status: string) => {
    void service.updateIssue(sub.issueId, { status });
  });
  return (
    <div className="mt-2.25 flex flex-col">
      <IssueDescriptionSection
        key={issue.issueId}
        description={issue.description}
        rows={4}
        hideHeader
        compact
        onSave={saveDescription}
      />
      <div className="h-3.5" />
      <IssueSubIssuesSection
        compact
        parentIssue={issue}
        subIssues={detail?.subIssues ?? EMPTY_LIST}
        statuses={service.board.visibleStatuses}
        agents={service.board.agents}
        onOpenIssue={open}
        onCreateSubIssue={create}
        onToggleStatus={toggle}
      />
      <div className="pt-3 pb-1.5">
        <Separator tone="subtle" />
      </div>
      <IssueActivitySection issueId={issue.issueId} compact />
    </div>
  );
});
