import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Agent,
  type AgentDraft,
  type CreateAgentInput,
  IAgentDataService,
  IAgentDraftDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { AgentDraftModel } from './agent-draft-model';
import { AgentInputError, agentError, agentFailure, type ReportError } from './agent-error';
import type { AgentListManager } from './agent-list-manager';
import { providerHint, validateAgentInput } from './agent-validation';
import { agentCoreMessages } from './i18n';
import type { ProviderCatalogModel } from './provider-catalog-model';

const avatarEmoji = ['🐱', '🐼', '🐻', '🦊', '🐙', '🦉', '🐝', '🐳', '🌱', '⭐'];

export class AgentDraftManager extends Disposable {
  static readonly deps = [IAgentDraftDataService, IAgentDataService, ISkillDataService] as const;
  private readonly drafts = new Map<string, AgentDraftModel>();
  private readonly submissions = new Map<string, Promise<string>>();

  constructor(
    private readonly agents: AgentListManager,
    private readonly catalog: ProviderCatalogModel,
    private readonly refreshSkills: () => Promise<void>,
    private readonly report: ReportError,
    private readonly storage: IAgentDraftDataService,
    private readonly data: IAgentDataService,
    private readonly skills: ISkillDataService,
  ) {
    super();
  }

  get(key: string): AgentDraftModel | undefined {
    return this.drafts.get(key);
  }

  create(from?: { agentId: string }): string {
    const key = crypto.randomUUID();
    const agent = from && this.agents.model.agents.get(from.agentId);
    if (from && !agent) {
      const cause = agentFailure(StatusCode.agentNotFound);
      this.report({ agentId: from.agentId, error: agentError(cause) });
      throw cause;
    }
    const model = agent ? new AgentDraftModel(key, duplicate(agent)) : this.blank(key);
    this.drafts.set(key, model);
    this.persist(model, model.draft);
    return key;
  }

  restore(key: string): AgentDraftModel {
    const existing = this.drafts.get(key);
    if (existing) {
      return existing;
    }
    let model = this.blank(key);
    try {
      const stored = this.storage.readDraft(key);
      if (stored) {
        model = new AgentDraftModel(
          key,
          stored,
          stored.step === 1 && !stored.provider ? stored.input.avatar : undefined,
        );
      }
    } catch (cause) {
      this.fail(model, cause);
    }
    this.drafts.set(key, model);
    return model;
  }

  update(key: string, patch: Partial<AgentDraft>): void {
    const model = this.drafts.get(key);
    if (!model || model.creating || model.createdAgentId) {
      return;
    }
    const settings =
      patch.provider !== undefined && patch.provider !== model.draft.provider
        ? { model: undefined, reasoningEffort: undefined, serviceTier: undefined }
        : {};
    const next = {
      ...model.draft,
      ...patch,
      input: { ...model.draft.input, ...settings, ...patch.input },
    };
    if (patch.provider !== undefined && patch.provider !== model.draft.provider) {
      next.disabledRuntimeSkills = patch.disabledRuntimeSkills;
    }
    runInAction(() => {
      model.draft = next;
      model.errors = {};
    });
    this.persist(model, next);
  }

  advance(key: string): boolean {
    const model = this.drafts.get(key);
    if (model?.step !== 1) {
      return false;
    }
    const provider = providerHint(model.draft.provider, this.catalog.providers);
    if (provider) {
      runInAction(() => {
        model.errors = { provider };
      });
      return false;
    }
    this.update(key, { step: 2 });
    return true;
  }

  async setAvatar(key: string, resolve: () => Promise<string>): Promise<void> {
    const model = this.drafts.get(key);
    if (!model || model.creating || model.createdAgentId || model.uploadingAvatar) {
      return;
    }
    runInAction(() => {
      model.uploadingAvatar = true;
    });
    try {
      const avatar = await resolve();
      if (this.drafts.get(key) === model) {
        this.update(key, { input: { avatar } });
      }
    } catch (cause) {
      this.fail(model, cause);
      throw cause;
    } finally {
      runInAction(() => {
        model.uploadingAvatar = false;
      });
    }
  }

  discard(key: string): void {
    const model = this.drafts.get(key);
    if (model?.creating) {
      return;
    }
    try {
      if (!model?.createdAgentId || model.error) {
        this.storage.deleteDraft(key);
      }
      this.drafts.delete(key);
    } catch (cause) {
      if (model) {
        this.fail(model, cause);
      } else {
        this.report({ draftKey: key, error: agentError(cause) });
      }
      throw cause;
    }
  }

  submit(key: string): Promise<string> {
    const running = this.submissions.get(key);
    if (running !== undefined) {
      return running;
    }
    const task = this.createAgent(this.restore(key)).finally(() => this.submissions.delete(key));
    this.submissions.set(key, task);
    return task;
  }

  private async createAgent(model: AgentDraftModel): Promise<string> {
    if (model.createdAgentId) {
      return model.createdAgentId;
    }
    runInAction(() => {
      model.creating = true;
      model.error = undefined;
    });
    try {
      const agent = await this.data.createAgent(this.submission(model));
      this.agents.put(agent);
      try {
        this.storage.deleteDraft(model.key);
      } catch (cause) {
        this.fail(model, cause);
      }
      await this.configureSkills(model, agent);
      runInAction(() => {
        model.createdAgentId = agent.agentId;
      });
      return agent.agentId;
    } catch (cause) {
      this.fail(model, cause);
      throw cause;
    } finally {
      runInAction(() => {
        model.creating = false;
      });
    }
  }

  private submission(model: AgentDraftModel): CreateAgentInput {
    const { provider, input } = model.draft;
    const name = input.name ?? '';
    const errors = {
      ...validateAgentInput({ ...input, name }, this.agents.model.agents.values()),
      provider: providerHint(provider, this.catalog.providers),
    };
    runInAction(() => {
      model.errors = errors;
    });
    if (model.step !== 2 || !provider || Object.values(errors).some(Boolean)) {
      throw new AgentInputError(agentCoreMessages.t('errorCheckAgentConfig'));
    }
    if (model.uploadingAvatar) {
      throw new AgentInputError(agentCoreMessages.t('errorAvatarUploading'));
    }
    return { ...input, name, provider };
  }

  private async configureSkills(model: AgentDraftModel, agent: Agent): Promise<void> {
    const { skillIds, disabledSkillIds, disabledRuntimeSkills } = model.draft;
    const id = agent.agentId;
    let assigned = false;
    if (!skillIds.length && !disabledRuntimeSkills?.length) {
      return;
    }
    try {
      await this.agents.mutate(id, async () => {
        if (skillIds.length) {
          this.agents.put(await this.skills.setAgentSkills(id, skillIds));
          assigned = true;
        }
        for (const skillId of disabledSkillIds ?? []) {
          if (skillIds.includes(skillId)) {
            this.agents.put(await this.skills.setAgentSkillEnabled(id, skillId, false));
          }
        }
        if (disabledRuntimeSkills?.length) {
          this.agents.put(await this.skills.setDisabledRuntimeSkills(id, disabledRuntimeSkills));
        }
      });
    } catch (cause) {
      const reason = agentError(cause);
      const error = {
        ...reason,
        message: agentCoreMessages.t('errorAssignSkillsFailed', { message: reason.message }),
      };
      runInAction(() => {
        model.skillError = error;
      });
      this.report({ agentId: id, draftKey: model.key, error });
    }
    if (assigned) {
      await this.refreshSkills();
    }
  }

  private persist(model: AgentDraftModel, draft: AgentDraft): void {
    try {
      this.storage.writeDraft(model.key, draft);
      runInAction(() => {
        model.error = undefined;
      });
    } catch (cause) {
      this.fail(model, cause);
    }
  }

  private fail(model: AgentDraftModel, cause: unknown): void {
    const error = agentError(cause);
    runInAction(() => {
      model.error = error;
    });
    this.report({ draftKey: model.key, error });
  }

  private blank(key: string): AgentDraftModel {
    const avatar = `emoji:${avatarEmoji[Math.floor(Math.random() * avatarEmoji.length)]}`;
    return new AgentDraftModel(key, { step: 1, input: { avatar }, skillIds: [] }, avatar);
  }
}

function duplicate(agent: Agent): AgentDraft {
  const {
    agentId: _id,
    archivedAt: _archived,
    createdAt: _created,
    updatedAt: _updated,
    provider,
    skills,
    disabledRuntimeSkills,
    ...input
  } = agent;
  return {
    step: 2,
    provider,
    input: { ...input, name: agentCoreMessages.t('duplicateAgentName', { name: input.name }) },
    skillIds: skills.map((skill) => skill.skillId),
    disabledSkillIds: skills.filter((skill) => !skill.enabled).map((skill) => skill.skillId),
    disabledRuntimeSkills,
  };
}
