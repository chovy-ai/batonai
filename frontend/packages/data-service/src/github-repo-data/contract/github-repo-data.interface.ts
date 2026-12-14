import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface GitHubRepoRef {
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
}

export interface GitHubPageInput {
  readonly page?: number;
  readonly perPage?: number;
}

export interface GitHubPageInfo {
  readonly nextPage: number;
  readonly endCursor: string;
  readonly hasNextPage: boolean;
  readonly totalCount: number;
}

export interface GitHubLabel {
  readonly name: string;
  readonly color: string;
  readonly description: string;
}

export interface GitHubRepoPermissions {
  readonly admin: boolean;
  readonly maintain: boolean;
  readonly push: boolean;
  readonly triage: boolean;
  readonly pull: boolean;
}

export interface GitHubRepo {
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly fullName: string;
  readonly nativeRef: string;
  readonly defaultBranch: string;
  readonly isPrivate: boolean;
  readonly isArchived: boolean;
  readonly htmlUrl: string;
  readonly permissions: GitHubRepoPermissions;
  readonly mergeCommitAllowed?: boolean;
  readonly squashMergeAllowed?: boolean;
  readonly rebaseMergeAllowed?: boolean;
  readonly autoMergeAllowed?: boolean;
  readonly viewerPermission?: string;
}

export interface GitHubRemoteCandidate {
  readonly remoteName: string;
  readonly remoteUrl: string;
  readonly repo: GitHubRepoRef;
}

export interface LocalGitHubRepoResolution {
  readonly path: string;
  readonly gitRoot: string;
  readonly currentBranch: string;
  readonly primary?: GitHubRepoRef;
  readonly candidates: readonly GitHubRemoteCandidate[];
}

export interface GitHubRepoLabelsPage {
  readonly labels: readonly GitHubLabel[];
  readonly pageInfo: GitHubPageInfo;
}

export class GithubRepoDataError extends Error {
  constructor(
    readonly code: 'invalid-response',
    message: string,
  ) {
    super(message);
    this.name = 'GithubRepoDataError';
  }
}

/**
 * Resolves local Git repositories to GitHub coordinates and reads repository metadata and labels.
 * Calls are stateless and independent; transport failures propagate unchanged and malformed payloads reject with GithubRepoDataError.
 */
export interface IGithubRepoDataService extends BrandedService {
  resolveLocal(path: string, signal?: AbortSignal): Promise<LocalGitHubRepoResolution>;
  get(repo: GitHubRepoRef, signal?: AbortSignal): Promise<GitHubRepo>;
  listLabels(
    repo: GitHubRepoRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubRepoLabelsPage>;
}

export const IGithubRepoDataService =
  createServiceId<IGithubRepoDataService>()('githubRepoDataService');
