import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { AgentService } from '@batonai/proto/daemon/v1/agent';
import type { Provider } from '../../agent-conversation-data/agent-conversation-data.interface';
import { parse, providerSchema, required } from '../../common/daemon-response';
import type { Agent, AgentModel, IAgentDataService } from '../agent-data.interface';

export class AgentDataService extends Disposable implements IAgentDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listAgents(): Promise<Agent[]> {
    const client = await this.transport.createClient(AgentService);
    const { agents } = required(await client.listAgents({}));
    return agents
      .filter(({ provider }) => provider !== 'scripted')
      .map(({ provider, available, version, reason }) => ({
        provider: parse(providerSchema, provider),
        available,
        version,
        reason,
      }));
  }

  async listModels(provider: Provider): Promise<AgentModel[]> {
    const client = await this.transport.createClient(AgentService);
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
