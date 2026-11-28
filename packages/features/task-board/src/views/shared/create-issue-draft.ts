import type {
  IssueAssigneeKind,
  IssueStatus,
  TaskPriority,
} from '../../task-board/task-board.interface';

export interface CreateIssueDraft {
  readonly title: string;
  readonly labelIds?: readonly string[];
  readonly startAt?: string;
  readonly dueAt?: string;
  readonly agentPrompt?: string;
  readonly description: string;
  readonly status: string;
  readonly priority: TaskPriority;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly projectId: string;
}

let savedCreateIssueDraft: CreateIssueDraft | undefined;
const draftListeners = new Set<() => void>();
export function subscribeCreateIssueDraft(listener: () => void): () => void {
  draftListeners.add(listener);
  return () => {
    draftListeners.delete(listener);
  };
}
export function hasCreateIssueDraft(): boolean {
  return Boolean(savedCreateIssueDraft);
}

export function readCreateIssueDraft(): CreateIssueDraft | undefined {
  return savedCreateIssueDraft;
}

export function writeCreateIssueDraft(draft: CreateIssueDraft): void {
  if (draft.title.trim() || draft.description.trim() || draft.agentPrompt?.trim()) {
    savedCreateIssueDraft = draft;
  } else {
    savedCreateIssueDraft = undefined;
  }
  for (const listener of draftListeners) {
    listener();
  }
}

export function clearCreateIssueDraft(): void {
  savedCreateIssueDraft = undefined;
  for (const listener of draftListeners) {
    listener();
  }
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
    labelIds: saved?.labelIds ?? [],
    startAt: saved?.startAt,
    dueAt: saved?.dueAt,
    agentPrompt: saved?.agentPrompt ?? '',
    description: saved?.description ?? '',
    status: defaultStatus ?? saved?.status ?? fallbackStatus,
    priority: saved?.priority ?? 'medium',
    assigneeKind: saved?.assigneeKind,
    assigneeId: saved?.assigneeId,
    projectId: defaultProjectId ?? saved?.projectId ?? fallbackProjectId,
    restored: Boolean(saved),
  };
}
