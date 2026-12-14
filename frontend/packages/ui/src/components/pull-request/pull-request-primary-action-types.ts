export type PullRequestPrimaryActionKind =
  | 'resolve'
  | 'ready'
  | 'merge'
  | 'enable-auto-merge'
  | 'auto-merge-armed'
  | 'merged'
  | 'closed'
  | null;

export interface PullRequestPrimaryActionLabels {
  readonly readyForReview: string;
  readonly resolveConflicts: string;
  readonly mergeLabel: string;
  readonly mergingLabel: string;
  readonly confirmMerge: string;
  readonly enableAutoMerge: string;
  readonly enablingAutoMerge: string;
  readonly confirmAutoMerge: string;
  readonly autoMergeArmed: string;
  readonly autoMergeArmedTooltip: string;
  readonly mergedLabel: string;
  readonly closedLabel: string;
}

export interface PullRequestPrimaryActionProps {
  readonly pullRequestKey: string;
  readonly primaryAction: PullRequestPrimaryActionKind;
  readonly mergeBlockedReason?: string | null;
  readonly pendingAction?: string | null;
  readonly labels: PullRequestPrimaryActionLabels;
  readonly onReady?: () => void;
  readonly onMerge?: () => void;
  readonly onEnableAutoMerge?: () => void;
  readonly onResolveConflicts?: () => void;
}
