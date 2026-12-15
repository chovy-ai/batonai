import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Provider } from '../../agent-conversation-data';

export interface CloudSandbox {
  readonly id: string;
  readonly workspaceId: string;
  readonly kind: string;
  readonly vendor: string;
  readonly vendorInstanceId: string;
  readonly endpointUrl: string;
  readonly state: string;
  readonly status: string;
  readonly idle: boolean;
  readonly reason: string;
  readonly version: string;
  readonly instanceId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly reportedAt?: string;
}

export interface CloudProviderAccount {
  readonly provider: Provider;
  readonly loggedIn: boolean;
  readonly account: string;
  readonly detail: string;
}

export type CloudProviderLoginStatus =
  | 'pending'
  | 'awaiting_code'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface CloudProviderLoginSession {
  readonly id: string;
  readonly provider: Provider;
  readonly status: CloudProviderLoginStatus;
  readonly verificationUrl: string;
  readonly oneTimeCode: string;
  readonly account: string;
  readonly errorMsg: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export class CloudSandboxDataError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CloudSandboxDataError';
  }
}

/**
 * Manages cloud agent sandboxes and provider authentication sessions inside the user's sandbox
 * through the cloud server's CloudSandboxService endpoints. Transport failures propagate as
 * CloudRequestError; malformed responses reject with CloudSandboxDataError.
 */
export interface ICloudSandboxDataService extends BrandedService {
  readonly configured: boolean;
  listSandboxes(signal?: AbortSignal): Promise<CloudSandbox[]>;
  createSandbox(
    input?: { kind?: string; vendor?: string; template?: string },
    signal?: AbortSignal,
  ): Promise<CloudSandbox>;
  getSandbox(sandboxId: string, signal?: AbortSignal): Promise<CloudSandbox>;
  /** Returns an existing non-deleted agent sandbox or creates one (deduplicated concurrently). */
  ensureSandbox(signal?: AbortSignal): Promise<CloudSandbox>;
  getProviderAuthStatus(
    sandboxId: string,
    provider?: Provider,
    signal?: AbortSignal,
  ): Promise<CloudProviderAccount[]>;
  startProviderLogin(
    sandboxId: string,
    provider: Provider,
    signal?: AbortSignal,
  ): Promise<CloudProviderLoginSession>;
  getProviderLoginSession(
    sandboxId: string,
    loginId: string,
    signal?: AbortSignal,
  ): Promise<CloudProviderLoginSession>;
  submitProviderAuthCode(
    sandboxId: string,
    loginId: string,
    code: string,
    signal?: AbortSignal,
  ): Promise<CloudProviderLoginSession>;
  cancelProviderLogin(sandboxId: string, loginId: string, signal?: AbortSignal): Promise<void>;
  logoutProvider(sandboxId: string, provider: Provider, signal?: AbortSignal): Promise<void>;
}

export const ICloudSandboxDataService =
  createServiceId<ICloudSandboxDataService>()('cloudSandboxDataService');
