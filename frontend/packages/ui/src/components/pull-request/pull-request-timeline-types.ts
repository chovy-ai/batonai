import type { PullRequestActorView } from './pull-request-presentation';
import type { PullRequestReviewOutcome } from './pull-request-review-outcome';

export interface PullRequestTimelineConversationEntryView {
  readonly id: string;
  readonly commentId?: number;
  readonly kind: 'comment' | 'review';
  readonly actor?: PullRequestActorView;
  readonly body: string;
  readonly timestamp: string;
  readonly htmlUrl?: string;
  readonly path?: string;
  readonly reviewStateLabel?: string;
  readonly canEdit?: boolean;
}

export type PullRequestTimelineRowItem =
  | {
      readonly kind: 'opened';
      readonly id: string;
      readonly timestamp: string;
      readonly actor?: PullRequestActorView;
      readonly label: string;
    }
  | {
      readonly kind: 'commit';
      readonly id: string;
      readonly timestamp: string;
      readonly sha: string;
      readonly message: string;
      readonly author?: PullRequestActorView;
      readonly authorLabel: string;
      readonly additions?: number | null;
      readonly deletions?: number | null;
      readonly htmlUrl?: string;
    }
  | {
      readonly kind: 'comment_group';
      readonly id: string;
      readonly timestamp: string;
      readonly entries: readonly PullRequestTimelineConversationEntryView[];
    }
  | {
      readonly kind: 'review_thread';
      readonly id: string;
      readonly timestamp: string;
      readonly nativeRef: string;
      readonly path: string;
      readonly line: number;
      readonly isResolved: boolean;
      readonly isOutdated: boolean;
      readonly root: PullRequestTimelineConversationEntryView;
      readonly replies: readonly PullRequestTimelineConversationEntryView[];
    }
  | {
      readonly kind: 'review';
      readonly id: string;
      readonly timestamp: string;
      readonly actor?: PullRequestActorView;
      readonly outcome: PullRequestReviewOutcome;
      readonly verdictLabel: string;
      readonly stale?: boolean;
      readonly staleLabel?: string;
      readonly body: string;
      readonly htmlUrl?: string;
    }
  | {
      readonly kind: 'merged';
      readonly id: string;
      readonly timestamp: string;
      readonly actor?: PullRequestActorView;
      readonly label: string;
    }
  | {
      readonly kind: 'closed';
      readonly id: string;
      readonly timestamp: string;
      readonly actor?: PullRequestActorView;
      readonly label: string;
    };

export interface PullRequestTimelineLabels {
  readonly commented: string;
  readonly reviewed: string;
  readonly resolved: string;
  readonly outdated: string;
  readonly overview: string;
  readonly resolve: string;
  readonly unresolve: string;
  readonly edit: string;
  readonly writeTab: string;
  readonly previewTab: string;
  readonly save: string;
  readonly saving?: string;
  readonly cancel: string;
  readonly placeholder: string;
  readonly emptyPreview: string;
  readonly openOnHost: string;
  readonly untitledCommit: string;
  readonly formatCommentCount: (count: number) => string;
  readonly formatAuthorCount: (count: number) => string;
  readonly formatReplyCount: (count: number) => string;
}

export const DEFAULT_TIMELINE_LABELS: PullRequestTimelineLabels = {
  commented: 'commented',
  reviewed: 'reviewed',
  resolved: 'Resolved',
  outdated: 'Outdated',
  overview: 'Overview',
  resolve: 'Resolve',
  unresolve: 'Unresolve',
  edit: 'Edit comment',
  writeTab: 'Write',
  previewTab: 'Preview',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  placeholder: 'Edit comment',
  emptyPreview: 'Nothing to preview.',
  openOnHost: 'Open activity on host',
  untitledCommit: 'Untitled commit',
  formatCommentCount: (count) => `${count} ${count === 1 ? 'comment' : 'comments'}`,
  formatAuthorCount: (count) => `${count} ${count === 1 ? 'author' : 'authors'}`,
  formatReplyCount: (count) => `${count} ${count === 1 ? 'reply' : 'replies'}`,
};
