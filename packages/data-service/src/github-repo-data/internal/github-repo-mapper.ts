import type {
  GetGitHubRepoData,
  ListGitHubRepoLabelsData,
  GitHubLabel as ProtoGitHubLabel,
  GitHubPageInfo as ProtoGitHubPageInfo,
  GitHubRepoRef as ProtoGitHubRepoRef,
  ResolveLocalGitHubRepoData,
} from '@batonai/proto/daemon/v1/github';
import {
  type GitHubLabel,
  type GitHubPageInfo,
  type GitHubRepo,
  type GitHubRepoLabelsPage,
  type GitHubRepoRef,
  GithubRepoDataError,
  type LocalGitHubRepoResolution,
} from '../contract/github-repo-data.interface';

export function mapGitHubRepoRef(ref: ProtoGitHubRepoRef | undefined): GitHubRepoRef | undefined {
  if (!ref?.owner || !ref.repo) {
    return undefined;
  }
  return {
    host: ref.host || 'github.com',
    owner: ref.owner,
    repo: ref.repo,
  };
}

export function mapGitHubPageInfo(info: ProtoGitHubPageInfo | undefined): GitHubPageInfo {
  return {
    nextPage: info?.nextPage ?? 0,
    endCursor: info?.endCursor ?? '',
    hasNextPage: info?.hasNextPage ?? false,
    totalCount: info?.totalCount ?? 0,
  };
}

export function mapGitHubLabel(label: ProtoGitHubLabel): GitHubLabel {
  return {
    name: label.name,
    color: label.color,
    description: label.description,
  };
}

export function mapLocalGitHubRepoResolution(
  data: ResolveLocalGitHubRepoData | undefined,
): LocalGitHubRepoResolution {
  const resolution = data?.resolution;
  if (!resolution) {
    throw new GithubRepoDataError('invalid-response', 'Missing local GitHub repository resolution');
  }
  const candidates = resolution.candidates.flatMap((candidate) => {
    const repo = mapGitHubRepoRef(candidate.repo);
    if (!repo) {
      return [];
    }
    return [
      {
        remoteName: candidate.remoteName,
        remoteUrl: candidate.remoteUrl,
        repo,
      },
    ];
  });
  return {
    path: resolution.path,
    gitRoot: resolution.gitRoot,
    currentBranch: resolution.currentBranch,
    primary: mapGitHubRepoRef(resolution.primary),
    candidates,
  };
}

export function mapGitHubRepo(data: GetGitHubRepoData | undefined): GitHubRepo {
  const repo = data?.repo;
  if (!repo?.owner || !repo.repo) {
    throw new GithubRepoDataError('invalid-response', 'Missing GitHub repository metadata');
  }
  return {
    host: repo.host || 'github.com',
    owner: repo.owner,
    repo: repo.repo,
    fullName: repo.fullName || `${repo.owner}/${repo.repo}`,
    nativeRef: repo.nativeRef,
    defaultBranch: repo.defaultBranch,
    isPrivate: repo.isPrivate,
    isArchived: repo.isArchived,
    htmlUrl: repo.htmlUrl,
    mergeCommitAllowed: repo.mergeCommitAllowed,
    squashMergeAllowed: repo.squashMergeAllowed,
    rebaseMergeAllowed: repo.rebaseMergeAllowed,
    autoMergeAllowed: repo.autoMergeAllowed,
    viewerPermission: repo.viewerPermission || undefined,
    permissions: {
      admin: repo.permissions?.admin ?? false,
      maintain: repo.permissions?.maintain ?? false,
      push: repo.permissions?.push ?? false,
      triage: repo.permissions?.triage ?? false,
      pull: repo.permissions?.pull ?? false,
    },
  };
}

export function mapGitHubRepoLabelsPage(
  data: ListGitHubRepoLabelsData | undefined,
): GitHubRepoLabelsPage {
  if (!data) {
    throw new GithubRepoDataError('invalid-response', 'Missing GitHub repository labels response');
  }
  return {
    labels: data.labels.map(mapGitHubLabel),
    pageInfo: mapGitHubPageInfo(data.pageInfo),
  };
}
