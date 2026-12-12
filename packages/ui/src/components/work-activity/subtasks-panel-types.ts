import type { QuestionCardLabels, QuestionItemView } from '../interaction/question-card';

export type SubtaskApprovalScope = 'once' | 'session' | 'parent_session';

export interface SubtaskItemView {
  readonly taskId: string;
  readonly title: string;
  readonly targetName: string;
  readonly status: string;
  readonly preview: string;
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
  readonly question?: QuestionCardLabels;
}

export interface SubtasksPanelProps {
  readonly tasks: readonly SubtaskItemView[];
  readonly labels: SubtasksPanelLabels;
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
    scopes.push(['parent_session', labels.approveParentSession]);
  }
  return scopes;
}
