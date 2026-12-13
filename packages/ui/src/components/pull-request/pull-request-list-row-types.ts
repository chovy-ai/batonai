import type { PullRequestChangeBreakdownLabels } from './pull-request-change-breakdown';
import type { PullRequestCheckRunView } from './pull-request-check-run-row';
import type {
  PullRequestActorView,
  PullRequestChecksKind,
  PullRequestLabelView,
  PullRequestReviewKind,
  PullRequestStatusKind,
} from './pull-request-presentation';
import type {
  PullRequestSpeedActionKind,
  PullRequestSpeedActionsLabels,
} from './pull-request-speed-actions';

export interface PullRequestListRowItem {
  readonly id: string;
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  readonly htmlUrl: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
  readonly hasConflicts: boolean;
  readonly author?: PullRequestActorView;
  readonly headBranch: string;
  readonly additions: number;
  readonly deletions: number;
  readonly checksStatus: PullRequestChecksKind;
  readonly reviewStatus: PullRequestReviewKind;
  readonly labels: readonly PullRequestLabelView[];
  readonly updatedAt: string;
  readonly matchedElsewhere?: boolean;
}

export interface PullRequestListRowLabels {
  readonly statusLabel: string;
  readonly conflictLabel?: string;
  readonly checksLabel?: string;
  readonly checksLoadingText?: string;
  readonly checksEmptyText?: string;
  readonly checkDetailsLabel?: string;
  readonly reviewLabel?: string;
  readonly matchedElsewhereLabel?: string;
  readonly copyLink: string;
  readonly openExternal: string;
  readonly breakdownLabels?: PullRequestChangeBreakdownLabels;
  readonly speedActions?: PullRequestSpeedActionsLabels;
}

export interface PullRequestListRowProps {
  readonly item: PullRequestListRowItem;
  readonly labels: PullRequestListRowLabels;
  readonly selected: boolean;
  readonly showRepo?: boolean;
  readonly locale?: string;
  readonly checks?: readonly PullRequestCheckRunView[];
  readonly loadingChecks?: boolean;
  readonly closing?: boolean;
  readonly sweeping?: boolean;
  readonly onSelect: (item: PullRequestListRowItem) => void;
  readonly onIntent?: (item: PullRequestListRowItem | null) => void;
  readonly onLoadChecks?: (item: PullRequestListRowItem) => void;
  readonly onCopyLink?: (url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
  readonly onSpeedAction?: (
    item: PullRequestListRowItem,
    action: PullRequestSpeedActionKind,
  ) => void;
  readonly onCloseSweepStart?: (item: PullRequestListRowItem, event: PointerEvent) => void;
}
