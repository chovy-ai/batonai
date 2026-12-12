import type {
  PullRequestDetailTabId,
  PullRequestDetailTabItem,
} from './pull-request-detail-tab-bar';
import type {
  PullRequestActorView,
  PullRequestChecksKind,
  PullRequestLabelView,
  PullRequestStatusKind,
} from './pull-request-presentation';

export interface PullRequestDetailGhostSeed {
  readonly repository: string;
  readonly number: number;
  readonly title: string;
  readonly htmlUrl?: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft?: boolean;
  readonly author?: PullRequestActorView;
  readonly updatedAt?: string;
  readonly baseBranch?: string;
  readonly headBranch?: string;
  readonly additions?: number;
  readonly deletions?: number;
  readonly changedFiles?: number;
  readonly checksStatus?: PullRequestChecksKind;
  readonly labels?: readonly PullRequestLabelView[];
}

export interface PullRequestDetailSkeletonLabels {
  readonly loading: string;
  readonly updatedPrefix?: string;
  readonly copyCheckout?: string;
  readonly copiedCheckout?: string;
  readonly copyBranch?: string;
  readonly copiedBranch?: string;
  readonly reviewersHeading?: string;
  readonly labelsHeading?: string;
  readonly noLabels?: string;
  readonly descriptionHeading?: string;
  readonly checksPending?: string;
  readonly checksFailing?: string;
}

export interface PullRequestDetailSkeletonProps {
  readonly label?: string;
  readonly seed?: PullRequestDetailGhostSeed | null;
  readonly number?: number;
  readonly locale?: string;
  readonly tabs?: readonly PullRequestDetailTabItem[];
  readonly activeTab?: PullRequestDetailTabId;
  readonly labels?: PullRequestDetailSkeletonLabels;
  readonly onBack?: () => void;
  readonly onOpenUrl?: (url: string) => void;
}
