import type { GitHubPullRequest, GitHubRepoRef, PullRequestRef } from '@batonai/data-service';

export function formatRepoKey(repo: Pick<GitHubRepoRef, 'host' | 'owner' | 'repo'>): string {
  const host = (repo.host || 'github.com').toLowerCase();
  return `${host}/${repo.owner.toLowerCase()}/${repo.repo.toLowerCase()}`;
}

export function formatPullRequestKey(ref: PullRequestRef): string {
  return `${formatRepoKey(ref.repo)}#${ref.number}`;
}

export function pullRequestRefFromItem(pr: GitHubPullRequest): PullRequestRef {
  return {
    repo: { host: pr.host || 'github.com', owner: pr.owner, repo: pr.repo },
    number: pr.number,
  };
}

export function parsePullRequestRefFromSearch(
  repoParam: string | null,
  numberParam: string | null,
): PullRequestRef | undefined {
  if (!repoParam || !numberParam) {
    return undefined;
  }
  const number = Number.parseInt(numberParam, 10);
  if (!Number.isFinite(number) || number <= 0) {
    return undefined;
  }
  const parts = repoParam.split('/').filter(Boolean);
  if (parts.length === 2) {
    return {
      repo: { host: 'github.com', owner: parts[0] ?? '', repo: parts[1] ?? '' },
      number,
    };
  }
  if (parts.length === 3) {
    return {
      repo: { host: parts[0] ?? 'github.com', owner: parts[1] ?? '', repo: parts[2] ?? '' },
      number,
    };
  }
  return undefined;
}
