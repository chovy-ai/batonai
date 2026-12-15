import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { ProviderService } from '@batonai/proto/daemon/v1/provider';
import type { Provider } from '../../agent-conversation-data';
import { ICloudSandboxDataService } from '../../cloud-sandbox-data';
import { parse, providerSchema, required } from '../../common/daemon-response';
import type {
  IProviderDataService,
  ProviderMcpServer,
  ProviderModel,
  ProviderRuntime,
} from '../contract/provider-data.interface';

const CLOUD_MODELS: Readonly<Record<Provider, readonly ProviderModel[]>> = {
  claude: [
    {
      id: '',
      name: 'Claude Default',
      description: 'Default Claude model in the cloud sandbox',
      isDefault: true,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'claude-sonnet-4-6',
      name: 'Claude Sonnet 4.6',
      description: 'Fast and capable coding model',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'claude-opus-4-6',
      name: 'Claude Opus 4.6',
      description: 'Most capable reasoning model',
      isDefault: false,
      defaultReasoningEffort: 'high',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
  ],
  codex: [
    {
      id: '',
      name: 'Codex Default',
      description: 'Default Codex model in the cloud sandbox',
      isDefault: true,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'gpt-5.3-codex',
      name: 'GPT-5.3 Codex',
      description: 'Coding-focused reasoning model',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
  ],
  antigravity: [
    {
      id: '',
      name: 'Antigravity Default',
      description: 'Default Antigravity model in the cloud sandbox',
      isDefault: true,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
        { id: 'xhigh', description: 'Maximum reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'gemini-4-neon',
      name: 'Gemini 4 Neon',
      description: 'Antigravity Gemini 4 Neon',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
        { id: 'xhigh', description: 'Maximum reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'gemini-4-carbon',
      name: 'Gemini 4 Carbon',
      description: 'Antigravity Gemini 4 Carbon',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'gemini-4-hydrogen',
      name: 'Gemini 4 Hydrogen',
      description: 'Antigravity Gemini 4 Hydrogen',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
        { id: 'xhigh', description: 'Maximum reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'claude-opus-5-5',
      name: 'Claude Opus 5.5',
      description: 'Claude Opus 5.5 via Antigravity',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
    {
      id: 'claude-sonnet-5-5',
      name: 'Claude Sonnet 5.5',
      description: 'Claude Sonnet 5.5 via Antigravity',
      isDefault: false,
      defaultReasoningEffort: 'medium',
      reasoningEfforts: [
        { id: 'low', description: 'Fast responses' },
        { id: 'medium', description: 'Balanced reasoning' },
        { id: 'high', description: 'Deep reasoning' },
      ],
      speeds: [],
    },
  ],
};

export class ProviderDataService extends Disposable implements IProviderDataService {
  static readonly deps = [IDaemonTransportService, ICloudSandboxDataService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(
    private readonly transport: IDaemonTransportService,
    private readonly cloudSandbox?: ICloudSandboxDataService,
  ) {
    super();
  }

  async listProviders(): Promise<ProviderRuntime[]> {
    if (this.cloudSandbox?.configured) {
      return this.listCloudProviders(this.cloudSandbox);
    }
    const client = await this.transport.createClient(ProviderService);
    const { providers } = required(await client.listProviders({}));
    return providers
      .filter(({ provider }) => provider !== 'scripted')
      .map(({ provider, available, version, command, reason }) => ({
        provider: parse(providerSchema, provider),
        available,
        version,
        command,
        reason,
      }));
  }

  async listMcpServers(provider: Provider): Promise<ProviderMcpServer[]> {
    if (this.cloudSandbox?.configured) {
      return [];
    }
    const client = await this.transport.createClient(ProviderService);
    const { servers } = required(await client.listMcpServers({ provider }));
    return servers.map(({ name, command, args, url, path }) => ({
      name,
      command,
      args,
      url,
      path,
    }));
  }

  async listModels(provider: Provider): Promise<ProviderModel[]> {
    if (this.cloudSandbox?.configured) {
      return [...(CLOUD_MODELS[provider] ?? [])];
    }
    const client = await this.transport.createClient(ProviderService);
    const { models } = required(await client.listModels({ provider }));
    return models.map(
      ({ id, name, description, isDefault, reasoningEfforts, defaultReasoningEffort, speeds }) => ({
        id,
        name,
        description,
        isDefault,
        defaultReasoningEffort,
        reasoningEfforts: reasoningEfforts.map(({ id, description }) => ({ id, description })),
        speeds: speeds.map(({ id, name, description }) => ({ id, name, description })),
      }),
    );
  }

  private async listCloudProviders(sandbox: ICloudSandboxDataService): Promise<ProviderRuntime[]> {
    try {
      const sb = await sandbox.ensureSandbox();
      const accounts = await sandbox.getProviderAuthStatus(sb.id);
      if (accounts.length > 0) {
        return accounts.map((acc) => ({
          provider: acc.provider,
          available: acc.loggedIn,
          version: acc.account || (acc.loggedIn ? 'sandbox' : ''),
          command: 'sandbox',
          reason: acc.loggedIn ? undefined : 'Not logged in',
        }));
      }
    } catch {
      // Fallback to showing claude/codex as needing sandbox login when sandbox is still booting.
    }
    return [
      {
        provider: 'claude',
        available: false,
        version: '',
        command: 'sandbox',
        reason: 'Not logged in',
      },
      {
        provider: 'codex',
        available: false,
        version: '',
        command: 'sandbox',
        reason: 'Not logged in',
      },
      {
        provider: 'antigravity',
        available: false,
        version: '',
        command: 'sandbox',
        reason: 'Not logged in',
      },
    ];
  }
}
