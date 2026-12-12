import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  PullRequestChecksStatus,
  PullRequestReviewEvent,
  PullRequestReviewStatus,
} from '../github-pull-request-data/github-pull-request-data.interface';

export type PullRequestListStateFilter = 'open' | 'closed' | 'all';
export type PullRequestInvolvementFilter = 'all' | 'authored' | 'review_requested' | 'involved';
export type PullRequestDraftFilter = 'all' | 'ready' | 'draft';
export type PullRequestSortField = 'updated' | 'created' | 'number';
export type PullRequestSortDirection = 'desc' | 'asc';
export type PullRequestGroupBy = 'none' | 'repository' | 'status' | 'author';
export type PullRequestCommentFilter = 'all' | 'unresolved' | 'comments' | 'reviews';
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
  readonly sortField: PullRequestSortField;
  readonly sortDirection: PullRequestSortDirection;
  readonly groupBy: PullRequestGroupBy;
  readonly searchQuery: string;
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
