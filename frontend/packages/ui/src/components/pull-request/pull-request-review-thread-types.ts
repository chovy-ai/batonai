import type { PullRequestCommentCardLabels } from './pull-request-comment-card-types';
import type { PullRequestMarkdownEditorLabels } from './pull-request-markdown-editor';
import type { PullRequestActorView } from './pull-request-presentation';

export interface PullRequestReviewThreadCommentView {
  readonly id: number;
  readonly author?: PullRequestActorView;
  readonly body: string;
  readonly htmlUrl?: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export interface PullRequestReviewThreadView {
  readonly nativeRef: string;
  readonly path: string;
  readonly line: number;
  readonly isResolved: boolean;
  readonly isOutdated: boolean;
  readonly comments: readonly PullRequestReviewThreadCommentView[];
}

export interface PullRequestReviewThreadCardLabels {
  readonly resolved: string;
  readonly outdated: string;
  readonly resolve: string;
  readonly unresolve: string;
  readonly replyPlaceholder: string;
  readonly replyAction: string;
  readonly cancel?: string;
  readonly writeTab?: string;
  readonly previewTab?: string;
  readonly emptyPreview?: string;
  readonly replyCount?: (count: number) => string;
  readonly showMoreReplies: (count: number) => string;
  readonly commentCard?: PullRequestCommentCardLabels;
}

export interface PullRequestReviewThreadCardProps {
  readonly reviewThread: PullRequestReviewThreadView;
  readonly scopeKey?: string;
  readonly repoBaseUrl?: string;
  readonly showPathHeader?: boolean;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestReviewThreadCardLabels;
  readonly onReply: (nativeRef: string, body: string) => Promise<boolean> | boolean;
  readonly onToggleResolved: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const FALLBACK_THREAD_COMMENT_LABELS: PullRequestCommentCardLabels = {
  edit: 'Edit',
  delete: 'Delete',
  confirmDelete: 'Confirm delete',
  writeTab: 'Write',
  previewTab: 'Preview',
  save: 'Save',
  cancel: 'Cancel',
  placeholder: 'Reply…',
  emptyPreview: 'Nothing to preview.',
};

export function buildThreadReplyEditorLabels(
  labels: PullRequestReviewThreadCardLabels,
  commentLabels: PullRequestCommentCardLabels,
): PullRequestMarkdownEditorLabels {
  return {
    writeTab: labels.writeTab ?? commentLabels.writeTab,
    previewTab: labels.previewTab ?? commentLabels.previewTab,
    placeholder: labels.replyPlaceholder,
    emptyPreview: labels.emptyPreview ?? commentLabels.emptyPreview,
    submit: labels.replyAction,
    saving: commentLabels.saving,
    cancel: labels.cancel ?? commentLabels.cancel,
  };
}
