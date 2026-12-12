import { Disposable } from '@batonai/bedrock/dispose';
import {
  type AgentProvider,
  IDaemonInfoDataService,
  IProviderDataService,
  ISkillDataService,
  type Provider,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { AgentError, LoadStatus } from '../agent.interface';
import { agentError, type ReportError } from './agent-error';
import { LoadModel } from './load-model';
import { ProviderCatalogModel } from './provider-catalog-model';
import { RuntimeMcpModel } from './runtime-mcp-model';
import { RuntimeSkillsModel } from './runtime-skills-model';

export class CatalogManager extends Disposable {
  static readonly deps = [IProviderDataService, IDaemonInfoDataService, ISkillDataService] as const;
  readonly model = new ProviderCatalogModel();
  private readonly mcp = new Map<AgentProvider, RuntimeMcpModel>();
  private readonly runtime = new Map<AgentProvider, RuntimeSkillsModel>();

  constructor(
    private readonly report: ReportError,
    private readonly providerData: IProviderDataService,
    private readonly daemonInfo: IDaemonInfoDataService,
    private readonly skillData: ISkillDataService,
  ) {
    super();
  }

  async load(): Promise<void> {
    await Promise.all([
      this.read(
        this.model.providerLoad,
        () => this.providerData.listProviders(),
        (providers) => {
          this.model.providers = providers;
        },
      ),
      this.read(
        this.model.hostnameLoad,
        () => this.daemonInfo.getInfo(),
        (info) => {
          this.model.hostname = info.hostname;
        },
      ),
    ]);
  }

  loadModels(provider: Provider): Promise<void> {
    const existing = this.model.modelLoads.get(provider);
    if (existing?.status === 'ready') {
      return Promise.resolve();
    }
    const load = existing ?? new LoadModel();
    runInAction(() => this.model.modelLoads.set(provider, load));
    return this.read(
      load,
      () => this.providerData.listModels(provider),
      (models) => this.model.models.set(provider, models),
    );
  }

  runtimeMcp(provider: AgentProvider): RuntimeMcpModel {
    const existing = this.mcp.get(provider);
    if (existing) {
      return existing;
    }
    const model = new RuntimeMcpModel();
    this.mcp.set(provider, model);
    return model;
  }

  refreshRuntimeMcp(provider: AgentProvider): Promise<void> {
    const model = this.runtimeMcp(provider);
    return this.read(
      model,
      () =>
        provider === 'scripted' ? Promise.resolve([]) : this.providerData.listMcpServers(provider),
      (servers) => {
        model.servers = servers;
      },
    );
  }

  runtimeSkills(provider: AgentProvider): RuntimeSkillsModel {
    const existing = this.runtime.get(provider);
    if (existing) {
      return existing;
    }
    const model = new RuntimeSkillsModel();
    this.runtime.set(provider, model);
    return model;
  }

  refreshRuntimeSkills(provider: AgentProvider): Promise<void> {
    const model = this.runtimeSkills(provider);
    return this.read(
      model,
      () => this.skillData.listRuntimeSkills(provider),
      (skills) => {
        model.skills = skills;
      },
    );
  }

  private async read<T>(
    model: { status: LoadStatus; error: AgentError | undefined },
    read: () => Promise<T>,
    apply: (value: T) => void,
  ): Promise<void> {
    if (model.status === 'loading') {
      return;
    }
    runInAction(() => {
      model.status = 'loading';
      model.error = undefined;
    });
    try {
      const value = await read();
      runInAction(() => {
        apply(value);
        model.status = 'ready';
      });
    } catch (cause) {
      const error = agentError(cause);
      runInAction(() => {
        model.status = 'error';
        model.error = error;
      });
      this.report({ error });
    }
  }
}
