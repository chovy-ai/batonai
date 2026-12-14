import type { ReactNode } from 'react';
import type { PullRequestActorView } from './pull-request-presentation';
import type { PullRequestReviewOutcome } from './pull-request-review-outcome';

export interface PullRequestCommentCardLabels {
  readonly edit: string;
  readonly delete: string;
  readonly confirmDelete: string;
  readonly writeTab: string;
  readonly previewTab: string;
  readonly save: string;
  readonly saving?: string;
  readonly cancel: string;
  readonly placeholder: string;
  readonly emptyPreview: string;
  readonly showFullComment?: string;
  readonly showLess?: string;
  readonly openOnHost?: string;
  readonly openProfile?: string;
  readonly edited?: string;
  readonly outdated?: string;
}

export interface PullRequestCommentCardProps {
  readonly commentId: number;
  readonly scopeKey?: string;
  readonly author?: PullRequestActorView;
  readonly body: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly htmlUrl?: string;
  readonly repoBaseUrl?: string;
  readonly outcome?: PullRequestReviewOutcome | null;
  readonly outcomeLabel?: string;
  readonly reviewStateLabel?: string;
  readonly locationPath?: string;
  readonly locationLine?: number;
  readonly isOutdated?: boolean;
  readonly headerActions?: ReactNode;
  readonly canModify?: boolean;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestCommentCardLabels;
  readonly onUpdate?: (commentId: number, nextBody: string) => Promise<boolean> | boolean;
  readonly onDelete?: (commentId: number) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export function formatCommentLocation(path?: string, line?: number): string {
  if (!path) {
    return '';
  }
  return line && line > 0 ? `${path}:${line}` : path;
}
