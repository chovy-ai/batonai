import { type MouseEvent, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { QuestionCardLabels, QuestionItemView } from '../interaction/question-card';
import {
  type ProviderBrandKind,
  resolveProviderBrand,
  resolveSubagentStatusMeta,
  type SubagentRowStatus,
} from './subagent-visuals';

export type SubtaskApprovalScope = 'once' | 'session' | 'root_session';

export interface SubtaskItemView {
  readonly taskId: string;
  readonly title: string;
  readonly targetName: string;
  readonly status: string;
  readonly preview: string;
  readonly depth?: number;
  readonly runningChildren?: number;
  readonly elapsedLabel?: string;
  readonly updatedAtLabel?: string;
  readonly isOpenInPanel?: boolean;
  readonly pendingInteractionId?: string;
  readonly pendingKind?: 'approval' | 'question';
  readonly pendingQuestions?: readonly QuestionItemView[];
  readonly grantUsesCount?: number;
}

export interface SubtasksPanelLabels {
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly approveOnce: string;
  readonly approveSession?: string;
  readonly approveParentSession?: string;
  readonly decline: string;
  readonly openThread?: string;
  readonly grantUsesLabel?: string;
  readonly loading?: string;
  readonly retry?: string;
  readonly question?: QuestionCardLabels;
}

export interface SubtasksPanelProps {
  readonly tasks: readonly SubtaskItemView[];
  readonly loading?: boolean;
  readonly error?: string;
  readonly labels: SubtasksPanelLabels;
  readonly onRetry?: () => void;
  readonly onSelectTask?: (taskId: string) => void;
  readonly onApproveTask?: (
    taskId: string,
    interactionId: string,
    scope?: SubtaskApprovalScope,
  ) => void;
  readonly onDeclineTask?: (taskId: string, interactionId: string) => void;
  readonly onAnswerQuestion?: (
    taskId: string,
    interactionId: string,
    answers: Record<string, string[]>,
  ) => void;
  readonly onCancelQuestion?: (taskId: string, interactionId: string) => void;
}

export const DEFAULT_SUBTASK_QUESTION_LABELS: QuestionCardLabels = {
  title: 'Question',
  otherPlaceholder: 'Type an answer…',
  secretPlaceholder: 'Enter secret value…',
  previous: 'Back',
  next: 'Next',
  submit: 'Submit',
  cancel: 'Cancel',
};

export function buildSubtaskApprovalScopes(
  labels: SubtasksPanelLabels,
): Array<readonly [SubtaskApprovalScope, string]> {
  const scopes: Array<readonly [SubtaskApprovalScope, string]> = [['once', labels.approveOnce]];
  if (labels.approveSession) {
    scopes.push(['session', labels.approveSession]);
  }
  if (labels.approveParentSession) {
    scopes.push(['root_session', labels.approveParentSession]);
  }
  return scopes;
}

export interface SubtaskStatusDisplay {
  readonly label: string;
  readonly dotClass: string;
  readonly textClass: string;
  readonly running: boolean;
  readonly waiting: boolean;
  readonly failed: boolean;
}

export function resolveSubtaskStatusDisplay(status: string): SubtaskStatusDisplay {
  const meta = resolveSubagentStatusMeta(status as SubagentRowStatus);
  const textClass = meta.waiting
    ? 'font-medium text-info-foreground'
    : meta.running
      ? 'text-info-foreground'
      : meta.failed
        ? 'text-destructive'
        : 'text-muted-foreground';
  return {
    label: meta.label,
    dotClass: meta.dotClass,
    textClass,
    running: meta.running,
    waiting: meta.waiting,
    failed: meta.failed,
  };
}

export function resolveSubtaskProviderBrand(targetName: string): ProviderBrandKind {
  return resolveProviderBrand(targetName);
}

export function hasPendingSubtaskInteraction(task: SubtaskItemView): boolean {
  if (!task.pendingInteractionId) {
    return false;
  }
  return (
    task.pendingKind === 'approval' ||
    (task.pendingKind === 'question' && Boolean(task.pendingQuestions?.length))
  );
}

export function formatSubtaskRowMeta(task: SubtaskItemView): {
  readonly title: string;
  readonly detail: string;
} {
  const title = task.title || task.targetName;
  const showTarget =
    Boolean(task.targetName) && task.targetName.toLowerCase() !== title.toLowerCase();
  const detail = [showTarget ? task.targetName : '', task.preview].filter(Boolean).join(' · ');
  return { title, detail };
}

export function findSubtaskOwnerId(
  tasks: readonly SubtaskItemView[],
  interactionId: string,
): string | undefined {
  return tasks.find((task) => task.pendingInteractionId === interactionId)?.taskId;
}

export function dispatchSubtaskDecision(
  dataset: DOMStringMap,
  onApproveTask: SubtasksPanelProps['onApproveTask'],
  onDeclineTask: SubtasksPanelProps['onDeclineTask'],
): void {
  const { taskId, interactionId, decision, scope } = dataset;
  if (!taskId || !interactionId) {
    return;
  }
  if (decision === 'decline') {
    onDeclineTask?.(taskId, interactionId);
  } else if (scope === 'session' || scope === 'root_session') {
    onApproveTask?.(taskId, interactionId, scope);
  } else {
    onApproveTask?.(taskId, interactionId);
  }
}

export const SUBTASK_UI_CLASSES = {
  rowBase: 'flex w-full min-w-0 items-center gap-2.5 rounded-md text-left',
  rowInteractive:
    'cursor-pointer outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
  itemPending: 'my-1 rounded-lg border border-border/70 bg-card/70 p-2',
  avatar:
    'relative flex size-6 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted text-muted-foreground',
  dot: 'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
} as const;

export function summarizeSubtaskFooter(tasks: readonly SubtaskItemView[]): string {
  let running = 0;
  let waiting = 0;
  let failed = 0;
  let completed = 0;
  for (const task of tasks) {
    const status = resolveSubtaskStatusDisplay(task.status);
    if (status.running) {
      running += 1;
    } else if (status.waiting) {
      waiting += 1;
    } else if (status.failed) {
      failed += 1;
    } else if (task.status === 'completed') {
      completed += 1;
    }
  }
  const parts: string[] = [];
  if (running > 0) {
    parts.push(`${running} running`);
  }
  if (waiting > 0) {
    parts.push(`${waiting} waiting`);
  }
  if (failed > 0) {
    parts.push(`${failed} failed`);
  }
  if (completed > 0) {
    parts.push(`${completed} completed`);
  }
  const total = tasks.length === 1 ? '1 subtask' : `${tasks.length} subtasks`;
  return parts.length > 0 ? `${parts.join(' · ')} · ${total}` : total;
}

export function useSubtasksPanelHandlers(props: SubtasksPanelProps) {
  const { tasks, labels, onSelectTask, onApproveTask, onDeclineTask } = props;
  const questionLabels = useMemo(
    () => labels.question ?? DEFAULT_SUBTASK_QUESTION_LABELS,
    [labels.question],
  );
  const scopes = useMemo(() => buildSubtaskApprovalScopes(labels), [labels]);
  const footerSummary = useMemo(() => summarizeSubtaskFooter(tasks), [tasks]);

  const onSelect = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const id = e.currentTarget.dataset.taskId;
    if (id) {
      onSelectTask?.(id);
    }
  });
  const onDecision = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    dispatchSubtaskDecision(e.currentTarget.dataset, onApproveTask, onDeclineTask);
  });
  const onAnswer = usePersistCallback((id: string, answers: Record<string, string[]>) => {
    const owner = findSubtaskOwnerId(tasks, id);
    if (owner) {
      props.onAnswerQuestion?.(owner, id, answers);
    }
  });
  const onCancelQ = usePersistCallback((id: string) => {
    const owner = findSubtaskOwnerId(tasks, id);
    if (owner) {
      props.onCancelQuestion?.(owner, id);
    }
  });

  return { questionLabels, scopes, footerSummary, onSelect, onDecision, onAnswer, onCancelQ };
}
