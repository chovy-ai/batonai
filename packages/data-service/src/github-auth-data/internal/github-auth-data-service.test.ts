import { DaemonRequestError, type IDaemonTransportService, StatusCode } from '@batonai/infra';
import { GetGitHubAuthStatusDataSchema, GitHubAuthService } from '@batonai/proto/daemon/v1/github';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { GithubAuthDataError } from '../contract/github-auth-data.interface';
import { GithubAuthDataService } from './github-auth-data-service';

it('maps GitHub CLI auth status and propagates errors', async () => {
  const getGitHubAuthStatus = vi.fn(async () =>
    create(GetGitHubAuthStatusDataSchema, {
      auth: {
        installed: true,
        ghVersion: '2.67.0',
        accounts: [
          {
            host: 'github.com',
            login: 'octocat',
            active: true,
            status: 'logged_in',
            gitProtocol: 'https',
            scopes: ['repo', 'read:org'],
            tokenSource: 'keyring',
          },
        ],
      },
    }),
  );
  const createClient = vi.fn(async () => ({ getGitHubAuthStatus }));
  const transport: IDaemonTransportService = {
    _serviceBrand: undefined,
    createClient: createClient as unknown as IDaemonTransportService['createClient'],
    issueStreamTicket: async () => 'unused',
    start: async () => {},
    resourceUrl: () => '',
    readResource: async () => new Blob(),
    upload: async () => undefined,
  };
  const service = new GithubAuthDataService(transport);
  const { signal } = new AbortController();
  try {
    await expect(service.getStatus(signal)).resolves.toEqual({
      installed: true,
      ghVersion: '2.67.0',
      accounts: [
        {
          host: 'github.com',
          login: 'octocat',
          active: true,
          status: 'logged_in',
          gitProtocol: 'https',
          scopes: ['repo', 'read:org'],
          tokenSource: 'keyring',
        },
      ],
    });
    expect(createClient).toHaveBeenCalledWith(GitHubAuthService);

    getGitHubAuthStatus.mockResolvedValueOnce(create(GetGitHubAuthStatusDataSchema, {}));
    await expect(service.getStatus(signal)).rejects.toBeInstanceOf(GithubAuthDataError);

    const failure = new DaemonRequestError(StatusCode.unavailable, 'Daemon unavailable', 't1');
    getGitHubAuthStatus.mockRejectedValueOnce(failure);
    await expect(service.getStatus(signal)).rejects.toBe(failure);
  } finally {
    service.dispose();
  }
});
