import type { PullRequestMergeMethodKind } from './pull-request-merge-button';
import type { PullRequestStatusKind } from './pull-request-presentation';

export interface PullRequestActionsMenuLabels {
  readonly moreActions: string;
  readonly refreshing?: string;
  readonly refresh: string;
  readonly convertToDraft: string;
  readonly markReady: string;
  readonly mergeNow?: string;
  readonly confirmMerge?: string;
  readonly enableAutoMerge: string;
  readonly confirmAutoMerge?: string;
  readonly disableAutoMerge: string;
  readonly updateBranch: string;
  readonly changeBaseBranch?: string;
  readonly methodSquash?: string;
  readonly methodMerge?: string;
  readonly methodRebase?: string;
  readonly deleteBranchAfterMerge?: string;
  readonly openOnGithub: string;
  readonly copyLink: string;
  readonly copyNumber?: string;
  readonly closePr: string;
  readonly confirmClose?: string;
  readonly reopenPr: string;
}

export interface PullRequestActionsMenuProps {
  readonly pullRequestKey?: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
  readonly autoMergeEnabled: boolean;
  readonly allowAutoMerge: boolean;
  readonly refreshing?: boolean;
  readonly busy?: boolean;
  readonly showMergeNow?: boolean;
  readonly showUpdateBranch?: boolean;
  readonly showMergeOptions?: boolean;
  readonly selectedMergeMethod?: PullRequestMergeMethodKind;
  readonly deleteBranchAfterMerge?: boolean;
  readonly copyLinkShortcut?: string;
  readonly copyNumberShortcut?: string;
  readonly labels: PullRequestActionsMenuLabels;
  readonly onRefresh: () => void;
  readonly onSetDraft: () => void;
  readonly onMarkReady: () => void;
  readonly onMergeNow?: () => void;
  readonly onToggleAutoMerge: () => void;
  readonly onUpdateBranch: () => void;
  readonly onChangeBaseBranch?: () => void;
  readonly onSelectMergeMethod?: (method: PullRequestMergeMethodKind) => void;
  readonly onDeleteBranchChange?: (checked: boolean) => void;
  readonly onOpenExternal: () => void;
  readonly onCopyLink: () => void;
  readonly onCopyNumber?: () => void;
  readonly onClose: () => void;
  readonly onReopen: () => void;
}
