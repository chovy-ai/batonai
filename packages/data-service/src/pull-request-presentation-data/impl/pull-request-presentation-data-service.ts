import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import type {
  IPullRequestPresentationDataService,
  PullRequestLayoutPreferences,
  PullRequestListPreferences,
  PullRequestPendingReviewState,
  PullRequestViewedFilesState,
} from '../pull-request-presentation-data.interface';

const LIST_PREFS_KEY = 'pull-request-list-preferences:v1';
const PENDING_REVIEW_PREFIX = 'pull-request-pending-review:v1:';
const VIEWED_FILES_PREFIX = 'pull-request-viewed-files:v1:';
const LAYOUT_KEY = 'pull-request-layout:v1';

const DEFAULT_LIST_PREFERENCES: PullRequestListPreferences = {
  state: 'open',
  involvement: 'all',
  repositoryKey: '',
  author: '',
  labels: [],
  reviewStatus: 'all',
  checksStatus: 'all',
  draft: 'all',
  sortField: 'updated',
  sortDirection: 'desc',
  groupBy: 'repository',
  searchQuery: '',
};

const DEFAULT_PENDING_REVIEW: PullRequestPendingReviewState = {
  event: 'comment',
  reviewBody: '',
  commentBody: '',
  pendingComments: [],
};

const DEFAULT_LAYOUT: PullRequestLayoutPreferences = {
  detailWidth: 760,
  fileTreeOpen: true,
  fileTreeWidth: 240,
  hideTestFiles: false,
  commentFilter: 'all',
  diffViewMode: 'unified',
  diffWrapLines: false,
};

const listPreferencesSchema = z.object({
  state: z.enum(['open', 'closed', 'all']),
  involvement: z.enum(['all', 'authored', 'review_requested', 'involved']),
  repositoryKey: z.string(),
  author: z.string(),
  labels: z.array(z.string()),
  reviewStatus: z.enum(['all', 'none', 'pending', 'approved', 'changes_requested']),
  checksStatus: z.enum(['all', 'none', 'pending', 'running', 'passed', 'failed', 'cancelled']),
  draft: z.enum(['all', 'ready', 'draft']),
  sortField: z.enum(['updated', 'created', 'number']),
  sortDirection: z.enum(['desc', 'asc']),
  groupBy: z.enum(['none', 'repository', 'status', 'author']),
  searchQuery: z.string(),
});

const pendingReviewSchema = z.object({
  event: z.enum(['approve', 'request_changes', 'comment']),
  reviewBody: z.string(),
  commentBody: z.string(),
  pendingComments: z.array(
    z.object({
      id: z.string(),
      path: z.string(),
      line: z.number().int().positive(),
      side: z.enum(['LEFT', 'RIGHT']),
      body: z.string(),
      createdAt: z.string(),
    }),
  ),
});

const viewedFilesSchema = z.object({
  headSha: z.string(),
  paths: z.array(z.string()),
});

const layoutSchema = z.object({
  detailWidth: z.number().positive(),
  fileTreeOpen: z.boolean(),
  fileTreeWidth: z.number().positive(),
  hideTestFiles: z.boolean(),
  commentFilter: z.enum(['all', 'unresolved', 'comments', 'reviews']),
  diffViewMode: z.enum(['unified', 'split']),
  diffWrapLines: z.boolean(),
});

export class PullRequestPresentationDataService
  extends Disposable
  implements IPullRequestPresentationDataService
{
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readListPreferences(): PullRequestListPreferences {
    const raw = this.storage.read(LIST_PREFS_KEY);
    return raw === null ? DEFAULT_LIST_PREFERENCES : listPreferencesSchema.parse(JSON.parse(raw));
  }

  saveListPreferences(preferences: PullRequestListPreferences): void {
    this.storage.write(LIST_PREFS_KEY, JSON.stringify(preferences));
  }

  readPendingReview(prKey: string): PullRequestPendingReviewState {
    const raw = this.storage.read(`${PENDING_REVIEW_PREFIX}${prKey}`);
    return raw === null ? DEFAULT_PENDING_REVIEW : pendingReviewSchema.parse(JSON.parse(raw));
  }

  savePendingReview(prKey: string, state: PullRequestPendingReviewState): void {
    this.storage.write(`${PENDING_REVIEW_PREFIX}${prKey}`, JSON.stringify(state));
  }

  clearPendingReview(prKey: string): void {
    this.storage.remove(`${PENDING_REVIEW_PREFIX}${prKey}`);
  }

  readViewedFiles(prKey: string): PullRequestViewedFilesState | undefined {
    const raw = this.storage.read(`${VIEWED_FILES_PREFIX}${prKey}`);
    return raw === null ? undefined : viewedFilesSchema.parse(JSON.parse(raw));
  }

  saveViewedFiles(prKey: string, state: PullRequestViewedFilesState): void {
    this.storage.write(`${VIEWED_FILES_PREFIX}${prKey}`, JSON.stringify(state));
  }

  readLayout(): PullRequestLayoutPreferences {
    const raw = this.storage.read(LAYOUT_KEY);
    return raw === null ? DEFAULT_LAYOUT : layoutSchema.parse(JSON.parse(raw));
  }

  saveLayout(layout: PullRequestLayoutPreferences): void {
    this.storage.write(LAYOUT_KEY, JSON.stringify(layout));
  }
}
