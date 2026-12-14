import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { GitHubRepoService } from '@batonai/proto/daemon/v1/github';
import type {
  GitHubPageInput,
  GitHubRepo,
  GitHubRepoLabelsPage,
  GitHubRepoRef,
  IGithubRepoDataService,
  LocalGitHubRepoResolution,
} from '../contract/github-repo-data.interface';
import {
  mapGitHubRepo,
  mapGitHubRepoLabelsPage,
  mapLocalGitHubRepoResolution,
} from './github-repo-mapper';

const REPO_TIMEOUT_MS = 15_000;

export class GithubRepoDataService extends Disposable implements IGithubRepoDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async resolveLocal(path: string, signal?: AbortSignal): Promise<LocalGitHubRepoResolution> {
    const client = await this.transport.createClient(GitHubRepoService);
    const data = await client.resolveLocalGitHubRepo(
      { path },
      { signal, timeoutMs: REPO_TIMEOUT_MS },
    );
    return mapLocalGitHubRepoResolution(data);
  }

  async get(repo: GitHubRepoRef, signal?: AbortSignal): Promise<GitHubRepo> {
    const client = await this.transport.createClient(GitHubRepoService);
    const data = await client.getGitHubRepo(
      { repo, accountLogin: '' },
      { signal, timeoutMs: REPO_TIMEOUT_MS },
    );
    return mapGitHubRepo(data);
  }

  async listLabels(
    repo: GitHubRepoRef,
    page?: GitHubPageInput,
    signal?: AbortSignal,
  ): Promise<GitHubRepoLabelsPage> {
    const client = await this.transport.createClient(GitHubRepoService);
    const data = await client.listGitHubRepoLabels(
      {
        repo,
        accountLogin: '',
        page: page ? { page: page.page ?? 1, perPage: page.perPage ?? 100 } : undefined,
      },
      { signal, timeoutMs: REPO_TIMEOUT_MS },
    );
    return mapGitHubRepoLabelsPage(data);
  }
}
