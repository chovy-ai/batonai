import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { ProviderService } from '@batonai/proto/daemon/v1/provider';
import type { Provider } from '../../agent-conversation-data/contract/agent-conversation-data.interface';
import { parse, providerSchema, required } from '../../common/daemon-response';
import type {
  IProviderDataService,
  ProviderMcpServer,
  ProviderModel,
  ProviderRuntime,
} from '../contract/provider-data.interface';

export class ProviderDataService extends Disposable implements IProviderDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listProviders(): Promise<ProviderRuntime[]> {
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
    const client = await this.transport.createClient(ProviderService);
    const { models } = required(await client.listModels({ provider }));
    return models.map(
      ({
        id,
        name,
        description,
        isDefault,
        reasoningEfforts,
        defaultReasoningEffort,
        serviceTiers,
      }) => ({
        id,
        name,
        description,
        isDefault,
        defaultReasoningEffort,
        reasoningEfforts: reasoningEfforts.map(({ id, description }) => ({ id, description })),
        serviceTiers: serviceTiers.map(({ id, name, description }) => ({ id, name, description })),
      }),
    );
  }
}
