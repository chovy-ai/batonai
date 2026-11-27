import type {
  IssueAssigneeKind,
  IssueStatus,
  TaskPriority,
} from '../../task-board/task-board.interface';

export interface CreateIssueDraft {
  readonly title: string;
  readonly description: string;
  readonly status: string;
  readonly priority: TaskPriority;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly projectId: string;
}

let savedCreateIssueDraft: CreateIssueDraft | undefined;

export function readCreateIssueDraft(): CreateIssueDraft | undefined {
  return savedCreateIssueDraft;
}

export function writeCreateIssueDraft(draft: CreateIssueDraft): void {
  if (draft.title.trim() || draft.description.trim()) {
    savedCreateIssueDraft = draft;
  } else {
    savedCreateIssueDraft = undefined;
  }
}

export function clearCreateIssueDraft(): void {
  savedCreateIssueDraft = undefined;
}

export function resolveFallbackStatus(
  visibleStatuses: readonly IssueStatus[],
  defaultStatus?: string,
): string {
  return (
    defaultStatus ??
    visibleStatuses.find((item) => item.key === 'todo')?.key ??
    visibleStatuses.find((item) => item.category === 'unstarted')?.key ??
    visibleStatuses[0]?.key ??
    'todo'
  );
}

export function resolveCreateIssueInitialState(
  visibleStatuses: readonly IssueStatus[],
  boardProjectId: string | 'all',
  noProjectValue: string,
  defaultProjectId?: string,
  defaultStatus?: string,
): CreateIssueDraft & { readonly restored: boolean } {
  const saved = readCreateIssueDraft();
  const fallbackStatus = resolveFallbackStatus(visibleStatuses, defaultStatus);
  const fallbackProjectId =
    defaultProjectId ?? (boardProjectId === 'all' ? noProjectValue : boardProjectId);
  return {
    title: saved?.title ?? '',
    description: saved?.description ?? '',
    status: defaultStatus ?? saved?.status ?? fallbackStatus,
    priority: saved?.priority ?? 'medium',
    assigneeKind: saved?.assigneeKind,
    assigneeId: saved?.assigneeId,
    projectId: defaultProjectId ?? saved?.projectId ?? fallbackProjectId,
    restored: Boolean(saved),
  };
}
