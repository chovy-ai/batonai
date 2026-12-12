import type { Issue } from '../../task-board/task-board.interface';
import { sortProjectTreeIssues } from './issue-format';

export interface BoardIssuesSummary {
  readonly allIssuesCount: number;
  readonly myIssuesCount: number;
  readonly myAgentsCount: number;
  readonly issuesByProject: ReadonlyMap<string, readonly Issue[]>;
}

export function summarizeBoardIssues(issues: Iterable<Issue>): BoardIssuesSummary {
  let allIssuesCount = 0;
  let myIssuesCount = 0;
  let myAgentsCount = 0;
  const issuesByProject = new Map<string, Issue[]>();
  for (const issue of issues) {
    if (issue.archivedAt || issue.parentIssueId) {
      continue;
    }
    allIssuesCount += 1;
    if (issue.assigneeKind === 'user' || (!issue.assigneeKind && issue.creatorKind === 'user')) {
      myIssuesCount += 1;
    }
    if (issue.assigneeKind === 'agent' || issue.activeTaskId) {
      myAgentsCount += 1;
    }
    if (issue.projectId) {
      const list = issuesByProject.get(issue.projectId) ?? [];
      list.push(issue);
      issuesByProject.set(issue.projectId, list);
    }
  }
  for (const list of issuesByProject.values()) {
    sortProjectTreeIssues(list);
  }
  return { allIssuesCount, myIssuesCount, myAgentsCount, issuesByProject };
}
