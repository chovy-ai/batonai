import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  PullRequestChecksStatus,
  PullRequestReviewEvent,
  PullRequestReviewStatus,
} from '../../github-pull-request-data/contract/github-pull-request-data.interface';

export type PullRequestListStateFilter = 'open' | 'closed' | 'merged' | 'all';
export type PullRequestInvolvementFilter = 'all' | 'reviewing' | 'authored';
export type PullRequestDraftFilter = 'all' | 'only' | 'hide';
export type PullRequestSortMode =
  | 'ready'
  | 'blocked'
  | 'updated'
  | 'newest'
  | 'oldest'
  | 'largest'
  | 'smallest';
export interface PullRequestCommentFilter {
  readonly showBots: boolean;
  readonly showResolved: boolean;
}
export type PullRequestDiffViewMode = 'unified' | 'split';

export interface PullRequestListPreferences {
  readonly state: PullRequestListStateFilter;
  readonly involvement: PullRequestInvolvementFilter;
  readonly repositoryKey: string;
  readonly author: string;
  readonly labels: readonly string[];
  readonly reviewStatus: PullRequestReviewStatus | 'all';
  readonly checksStatus: PullRequestChecksStatus | 'all';
  readonly draft: PullRequestDraftFilter;
  readonly sort: PullRequestSortMode;
  readonly searchQuery: string;
}

export interface PullRequestSavedView {
  readonly id: string;
  readonly name: string;
  readonly preferences: PullRequestListPreferences;
}

export interface PullRequestPendingCommentDraft {
  readonly id: string;
  readonly path: string;
  readonly line: number;
  readonly side: 'LEFT' | 'RIGHT';
  readonly body: string;
  readonly createdAt: string;
}

export interface PullRequestPendingReviewState {
  readonly event: PullRequestReviewEvent;
  readonly reviewBody: string;
  readonly commentBody: string;
  readonly pendingComments: readonly PullRequestPendingCommentDraft[];
}

export interface PullRequestViewedFilesState {
  readonly headSha: string;
  readonly paths: readonly string[];
}

export interface PullRequestLayoutPreferences {
  readonly detailWidth: number;
  readonly fileTreeOpen: boolean;
  readonly fileTreeWidth: number;
  readonly hideTestFiles: boolean;
  readonly commentFilter: PullRequestCommentFilter;
  readonly diffViewMode: PullRequestDiffViewMode;
  readonly diffWrapLines: boolean;
}

/**
 * Persists pull-request list filters, pending review drafts, locally viewed files, and layout preferences synchronously in the desktop profile.
 * Storage and validation errors propagate to the caller.
 */
export interface IPullRequestPresentationDataService extends BrandedService {
  readListPreferences(): PullRequestListPreferences;
  saveListPreferences(preferences: PullRequestListPreferences): void;
  readSavedViews(): readonly PullRequestSavedView[];
  saveSavedViews(views: readonly PullRequestSavedView[]): void;
  readPendingReview(prKey: string): PullRequestPendingReviewState;
  savePendingReview(prKey: string, state: PullRequestPendingReviewState): void;
  clearPendingReview(prKey: string): void;
  readViewedFiles(prKey: string): PullRequestViewedFilesState | undefined;
  saveViewedFiles(prKey: string, state: PullRequestViewedFilesState): void;
  readLayout(): PullRequestLayoutPreferences;
  saveLayout(layout: PullRequestLayoutPreferences): void;
}

export const IPullRequestPresentationDataService =
  createServiceId<IPullRequestPresentationDataService>()('pullRequestPresentationDataService');
