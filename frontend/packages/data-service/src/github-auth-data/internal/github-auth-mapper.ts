import type { GetGitHubAuthStatusData } from '@batonai/proto/daemon/v1/github';
import { type GitHubAuthStatus, GithubAuthDataError } from '../contract/github-auth-data.interface';

export function mapGitHubAuthStatus(data: GetGitHubAuthStatusData | undefined): GitHubAuthStatus {
  const auth = data?.auth;
  if (!auth) {
    throw new GithubAuthDataError('invalid-response', 'Missing GitHub authentication status');
  }
  return {
    installed: auth.installed,
    ghVersion: auth.ghVersion,
    accounts: auth.accounts.map((account) => ({
      host: account.host,
      login: account.login,
      active: account.active,
      status: account.status,
      gitProtocol: account.gitProtocol,
      scopes: [...account.scopes],
      tokenSource: account.tokenSource,
    })),
  };
}
