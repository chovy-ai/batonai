import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface GitHubAuthAccount {
  readonly host: string;
  readonly login: string;
  readonly active: boolean;
  readonly status: string;
  readonly gitProtocol: string;
  readonly scopes: readonly string[];
  readonly tokenSource: string;
}

export interface GitHubAuthStatus {
  readonly installed: boolean;
  readonly ghVersion: string;
  readonly accounts: readonly GitHubAuthAccount[];
}

export class GithubAuthDataError extends Error {
  constructor(
    readonly code: 'invalid-response',
    message: string,
  ) {
    super(message);
    this.name = 'GithubAuthDataError';
  }
}

/**
 * Reads local GitHub CLI authentication status from the daemon.
 * Calls are stateless and independent; transport failures propagate unchanged and malformed payloads reject with GithubAuthDataError.
 */
export interface IGithubAuthDataService extends BrandedService {
  getStatus(signal?: AbortSignal): Promise<GitHubAuthStatus>;
}

export const IGithubAuthDataService =
  createServiceId<IGithubAuthDataService>()('githubAuthDataService');
