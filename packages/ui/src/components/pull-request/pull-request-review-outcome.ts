export type PullRequestReviewOutcome = 'approved' | 'changes-requested' | 'dismissed';

export function normalizePullRequestReviewOutcome(
  state: string | undefined | null,
): PullRequestReviewOutcome | null {
  switch (state?.trim().toLowerCase().replaceAll('_', '-')) {
    case 'approved':
      return 'approved';
    case 'changes-requested':
      return 'changes-requested';
    case 'dismissed':
      return 'dismissed';
    default:
      return null;
  }
}

export function pullRequestReviewOutcomeToneClassName(outcome: PullRequestReviewOutcome): string {
  switch (outcome) {
    case 'approved':
      return 'text-pr-open';
    case 'changes-requested':
      return 'text-destructive';
    case 'dismissed':
      return 'text-muted-foreground/70';
  }
}

export function pullRequestReviewOutcomeRingClassName(
  outcome: PullRequestReviewOutcome,
  stale = false,
): string {
  switch (outcome) {
    case 'approved':
      return stale ? 'ring-2 ring-pr-approved-stale-ring' : 'ring-2 ring-pr-approved-ring';
    case 'changes-requested':
      return stale ? 'ring-2 ring-pr-changes-requested-stale-ring' : 'ring-2 ring-destructive';
    case 'dismissed':
      return stale ? 'ring-2 ring-pr-dismissed-stale-ring' : 'ring-2 ring-muted-foreground/60';
  }
}

export function pullRequestReviewOutcomeFillClassName(outcome: PullRequestReviewOutcome): string {
  switch (outcome) {
    case 'approved':
      return 'fill-pr-approved-ring';
    case 'changes-requested':
      return 'fill-destructive';
    case 'dismissed':
      return 'fill-muted-foreground';
  }
}

export function pullRequestReviewOutcomeBadgeVariant(
  outcome: PullRequestReviewOutcome,
): 'success' | 'error' | 'outline' {
  switch (outcome) {
    case 'approved':
      return 'success';
    case 'changes-requested':
      return 'error';
    case 'dismissed':
      return 'outline';
  }
}
