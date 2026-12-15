import { Disposable } from '@batonai/bedrock/dispose';
import {
  AGENT_ROUTER_ID,
  type AgentDefinition,
  type AgentInput,
  IAgentDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { SettingsModel } from './settings-model';

export class AgentSkillManager extends Disposable {
  static readonly deps = [IAgentDataService, ISkillDataService] as const;

  constructor(
    private readonly state: SettingsModel,
    private readonly agentData: IAgentDataService,
    private readonly skillData: ISkillDataService,
  ) {
    super();
  }

  async refreshAgents(): Promise<void> {
    runInAction(() => {
      this.state.agentsLoading = true;
      this.state.agentsError = undefined;
    });
    try {
      const [active, archived, skills] = await Promise.all([
        this.agentData.listAgents(false),
        this.agentData.listAgents(true),
        this.skillData.listSkills(),
      ]);
      const sortedActive = [...active].sort((a, b) => {
        if (a.agentId === AGENT_ROUTER_ID && b.agentId !== AGENT_ROUTER_ID) {
          return -1;
        }
        if (b.agentId === AGENT_ROUTER_ID && a.agentId !== AGENT_ROUTER_ID) {
          return 1;
        }
        return a.name.localeCompare(b.name);
      });
      runInAction(() => {
        this.state.agents = sortedActive;
        this.state.archivedAgents = archived;
        this.state.skills = skills;
        this.state.agentsLoading = false;
      });
    } catch (error) {
      runInAction(() => {
        this.state.agentsLoading = false;
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async updateRouterInstructions(instructions: string): Promise<boolean> {
    const updated = await this.updateAgent(AGENT_ROUTER_ID, { instructions });
    return Boolean(updated);
  }

  async createAgent(input: AgentInput): Promise<AgentDefinition | undefined> {
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      const created = await this.agentData.createAgent(input);
      await this.refreshAgents();
      return created;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return undefined;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async updateAgent(agentId: string, input: AgentInput): Promise<AgentDefinition | undefined> {
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      const updated = await this.agentData.updateAgent(agentId, input);
      await this.refreshAgents();
      return updated;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return undefined;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async archiveAgent(agentId: string): Promise<boolean> {
    return this.runMutation(() => this.agentData.archiveAgent(agentId));
  }

  async restoreAgent(agentId: string): Promise<boolean> {
    return this.runMutation(() => this.agentData.restoreAgent(agentId));
  }

  async setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<boolean> {
    return this.runMutation(() => this.agentData.setAgentSkills(agentId, skillIds));
  }

  async setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<boolean> {
    return this.runMutation(() => this.agentData.setAgentSkillEnabled(agentId, skillId, enabled));
  }

  private async runMutation(action: () => Promise<unknown>): Promise<boolean> {
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      await action();
      await this.refreshAgents();
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }
}
