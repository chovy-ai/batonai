import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { GitHubAuthService } from '@batonai/proto/daemon/v1/github';
import type {
  GitHubAuthStatus,
  IGithubAuthDataService,
} from '../contract/github-auth-data.interface';
import { mapGitHubAuthStatus } from './github-auth-mapper';

const AUTH_STATUS_TIMEOUT_MS = 10_000;

export class GithubAuthDataService extends Disposable implements IGithubAuthDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async getStatus(signal?: AbortSignal): Promise<GitHubAuthStatus> {
    const client = await this.transport.createClient(GitHubAuthService);
    const data = await client.getGitHubAuthStatus(
      {},
      { signal, timeoutMs: AUTH_STATUS_TIMEOUT_MS },
    );
    return mapGitHubAuthStatus(data);
  }
}
