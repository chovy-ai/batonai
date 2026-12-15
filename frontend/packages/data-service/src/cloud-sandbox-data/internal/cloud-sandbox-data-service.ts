import { Disposable } from '@batonai/bedrock/dispose';
import { ICloudTransportService } from '@batonai/infra';
import type { Provider } from '../../agent-conversation-data';
import {
  type CloudProviderAccount,
  type CloudProviderLoginSession,
  type CloudProviderLoginStatus,
  type CloudSandbox,
  CloudSandboxDataError,
  type ICloudSandboxDataService,
} from '../contract/cloud-sandbox-data.interface';

export class CloudSandboxDataService extends Disposable implements ICloudSandboxDataService {
  static readonly deps = [ICloudTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly cloud: ICloudTransportService) {
    super();
  }

  get configured(): boolean {
    return this.cloud.configured && this.cloud.authenticated;
  }

  async listSandboxes(signal?: AbortSignal): Promise<CloudSandbox[]> {
    const raw = await this.cloud.request('GET', '/v1/sandboxes', undefined, signal);
    const obj = asRecord(raw, 'listSandboxes');
    const items = Array.isArray(obj.sandboxes) ? obj.sandboxes : [];
    return items.map(mapSandbox);
  }

  async createSandbox(
    input?: { kind?: string; vendor?: string; template?: string },
    signal?: AbortSignal,
  ): Promise<CloudSandbox> {
    const raw = await this.cloud.request(
      'POST',
      '/v1/sandboxes',
      {
        kind: input?.kind ?? 'agent',
        vendor: input?.vendor ?? 'agent37',
        ...(input?.template ? { template: input.template } : {}),
      },
      signal,
    );
    const obj = asRecord(raw, 'createSandbox');
    return mapSandbox(obj.sandbox);
  }

  async getSandbox(sandboxId: string, signal?: AbortSignal): Promise<CloudSandbox> {
    const raw = await this.cloud.request(
      'GET',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}`,
      undefined,
      signal,
    );
    const obj = asRecord(raw, 'getSandbox');
    return mapSandbox(obj.sandbox);
  }

  async ensureSandbox(signal?: AbortSignal): Promise<CloudSandbox> {
    const list = await this.listSandboxes(signal);
    const active = list.find((item) => item.kind === 'agent' && item.state !== 'deleted');
    if (active) {
      return active;
    }
    return this.createSandbox({ kind: 'agent', vendor: 'agent37' }, signal);
  }

  async getProviderAuthStatus(
    sandboxId: string,
    provider?: Provider,
    signal?: AbortSignal,
  ): Promise<CloudProviderAccount[]> {
    const query = provider ? `?provider=${encodeURIComponent(provider)}` : '';
    const raw = await this.cloud.request(
      'GET',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}/provider-auth${query}`,
      undefined,
      signal,
    );
    const obj = asRecord(raw, 'getProviderAuthStatus');
    const accounts = Array.isArray(obj.accounts) ? obj.accounts : [];
    return accounts
      .map(mapProviderAccount)
      .filter((item): item is CloudProviderAccount => Boolean(item));
  }

  async startProviderLogin(
    sandboxId: string,
    provider: Provider,
    signal?: AbortSignal,
  ): Promise<CloudProviderLoginSession> {
    const raw = await this.cloud.request(
      'POST',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}/provider-auth/login`,
      { provider },
      signal,
    );
    const obj = asRecord(raw, 'startProviderLogin');
    return mapLoginSession(obj.session);
  }

  async getProviderLoginSession(
    sandboxId: string,
    loginId: string,
    signal?: AbortSignal,
  ): Promise<CloudProviderLoginSession> {
    const raw = await this.cloud.request(
      'GET',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}/provider-auth/login/${encodeURIComponent(loginId)}`,
      undefined,
      signal,
    );
    const obj = asRecord(raw, 'getProviderLoginSession');
    return mapLoginSession(obj.session);
  }

  async submitProviderAuthCode(
    sandboxId: string,
    loginId: string,
    code: string,
    signal?: AbortSignal,
  ): Promise<CloudProviderLoginSession> {
    const raw = await this.cloud.request(
      'POST',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}/provider-auth/login/${encodeURIComponent(loginId)}/code`,
      { code },
      signal,
    );
    const obj = asRecord(raw, 'submitProviderAuthCode');
    return mapLoginSession(obj.session);
  }

  async cancelProviderLogin(
    sandboxId: string,
    loginId: string,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.cloud.request(
      'POST',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}/provider-auth/login/${encodeURIComponent(loginId)}/cancel`,
      {},
      signal,
    );
  }

  async logoutProvider(sandboxId: string, provider: Provider, signal?: AbortSignal): Promise<void> {
    await this.cloud.request(
      'POST',
      `/v1/sandboxes/${encodeURIComponent(sandboxId)}/provider-auth/logout`,
      { provider },
      signal,
    );
  }
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new CloudSandboxDataError(`Invalid ${label} response`);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function mapSandbox(value: unknown): CloudSandbox {
  const obj = asRecord(value, 'sandbox');
  const id = str(obj.id);
  if (!id) {
    throw new CloudSandboxDataError('Sandbox payload missing id');
  }
  return {
    id,
    workspaceId: str(obj.workspace_id),
    kind: str(obj.kind),
    vendor: str(obj.vendor),
    vendorInstanceId: str(obj.vendor_instance_id),
    endpointUrl: str(obj.endpoint_url),
    state: str(obj.state),
    status: str(obj.status),
    idle: Boolean(obj.idle),
    reason: str(obj.reason),
    version: str(obj.version),
    instanceId: str(obj.instance_id),
    createdAt: str(obj.created_at),
    updatedAt: str(obj.updated_at),
    reportedAt: typeof obj.reported_at === 'string' ? obj.reported_at : undefined,
  };
}

function toProvider(value: unknown): Provider | undefined {
  if (value === 'claude' || value === 'codex' || value === 'antigravity') {
    return value;
  }
  return undefined;
}

function mapProviderAccount(value: unknown): CloudProviderAccount | undefined {
  const obj = asRecord(value, 'providerAccount');
  const provider = toProvider(obj.provider);
  if (!provider) {
    return undefined;
  }
  return {
    provider,
    loggedIn: Boolean(obj.logged_in),
    account: str(obj.account),
    detail: str(obj.detail),
  };
}

function toLoginStatus(value: unknown): CloudProviderLoginStatus {
  switch (value) {
    case 'pending':
    case 'awaiting_code':
    case 'completed':
    case 'failed':
    case 'cancelled':
      return value;
    default:
      return 'pending';
  }
}

function stripAnsi(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) === 27 && value[i + 1] === '[') {
      i += 2;
      while (i < value.length && !/[A-Za-z]/.test(value[i] ?? '')) {
        i += 1;
      }
      continue;
    }
    out += value[i] ?? '';
  }
  return out.trim();
}

function mapLoginSession(value: unknown): CloudProviderLoginSession {
  const obj = asRecord(value, 'providerLoginSession');
  const id = str(obj.id);
  const provider = toProvider(obj.provider);
  if (!id || !provider) {
    throw new CloudSandboxDataError('Provider login session missing id or provider');
  }
  return {
    id,
    provider,
    status: toLoginStatus(obj.status),
    verificationUrl: stripAnsi(str(obj.verification_url)),
    oneTimeCode: stripAnsi(str(obj.one_time_code)),
    account: stripAnsi(str(obj.account)),
    errorMsg: stripAnsi(str(obj.error_msg)),
    createdAt: typeof obj.created_at === 'string' ? obj.created_at : undefined,
    updatedAt: typeof obj.updated_at === 'string' ? obj.updated_at : undefined,
  };
}
