import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Disposable, DisposableStore } from '@batonai/bedrock/dispose';
import {
  type AgentDraft,
  IAgentDataService,
  IAgentDraftDataService,
  IAgentMemoryDataService,
  IAgentPresentationDataService,
  IDaemonInfoDataService,
  IFileDataService,
  IProviderDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { configureLifecycle } from '@batonai/infra/register';
import { IAgentService } from '../src/agent/agent.interface';
import { configureAgentFeature } from '../src/register';
import { configAgent, configSkills, timestamp } from './agent-config-data';
import { configMemoryAdapter } from './agent-config-memory';

export async function prepareAgentConfigFixture(
  scenario: 'default' | 'empty' | 'archived' | 'long' | 'failures' = 'default',
) {
  let agent = structuredClone(configAgent);
  let prepared = false;
  const failures = new Set(['save', 'skills', 'mcp', 'memory']);
  const failOnce = (operation: string) => {
    if (prepared && scenario === 'failures' && failures.delete(operation)) {
      throw new Error(`Fixture ${operation} failure`);
    }
  };
  if (scenario === 'empty') {
    agent = { ...agent, instructions: '', skills: [], mcpConfig: { mcpServers: {} } };
  }
  if (scenario === 'archived') {
    agent = { ...agent, archivedAt: timestamp };
  }
  if (scenario === 'long') {
    agent = {
      ...agent,
      name: '超长智能体名称与可访问性验证'.repeat(3),
      description: agent.description.repeat(5),
    };
  }
  const drafts = new Map<string, AgentDraft>();
  class ConfigAgentDataService extends Disposable implements IAgentDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    listAgents: IAgentDataService['listAgents'] = async (archived) => {
      return Boolean(agent.archivedAt) === archived ? [agent] : [];
    };
    getAgent: IAgentDataService['getAgent'] = async () => {
      return agent;
    };
    createAgent: IAgentDataService['createAgent'] = async (input) => {
      agent = { ...agent, ...input };
      return agent;
    };
    updateAgent: IAgentDataService['updateAgent'] = async (_, input) => {
      failOnce('save');
      agent = { ...agent, ...input };
      return agent;
    };
    archiveAgent: IAgentDataService['archiveAgent'] = async () => {
      agent = { ...agent, archivedAt: timestamp };
      return agent;
    };
    restoreAgent: IAgentDataService['restoreAgent'] = async () => {
      agent = { ...agent, archivedAt: undefined };
      return agent;
    };
  }
  class ConfigSkillDataService extends Disposable implements ISkillDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    listSkills: ISkillDataService['listSkills'] = async () => {
      return configSkills.map((skill) => ({
        skill,
        agents: agent.skills.some(({ skillId }) => skillId === skill.skillId)
          ? [{ agentId: agent.agentId, name: agent.name }]
          : [],
      }));
    };
    getSkill: ISkillDataService['getSkill'] = async (id) => {
      const skill = configSkills.find(({ skillId }) => skillId === id);
      if (!skill) {
        throw new Error('Skill not found');
      }
      return skill;
    };
    createSkill: ISkillDataService['createSkill'] = async (name, description) => {
      return {
        skillId: name,
        name,
        description,
        content: '',
        files: [],
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    };
    updateSkill: ISkillDataService['updateSkill'] = async (id, input) => {
      return { ...(await this.getSkill(id)), ...input };
    };
    deleteSkill: ISkillDataService['deleteSkill'] = async () => {};
    setAgentSkills: ISkillDataService['setAgentSkills'] = async (_, ids) => {
      agent = {
        ...agent,
        skills: ids.map((skillId) => ({
          skillId,
          enabled: agent.skills.find((skill) => skill.skillId === skillId)?.enabled ?? true,
        })),
      };
      return agent;
    };
    setAgentSkillEnabled: ISkillDataService['setAgentSkillEnabled'] = async (_, id, enabled) => {
      agent = {
        ...agent,
        skills: agent.skills.map((skill) => (skill.skillId === id ? { ...skill, enabled } : skill)),
      };
      return agent;
    };
    setDisabledRuntimeSkills: ISkillDataService['setDisabledRuntimeSkills'] = async (_, names) => {
      agent = { ...agent, disabledRuntimeSkills: names };
      return agent;
    };
    listRuntimeSkills: ISkillDataService['listRuntimeSkills'] = async () => {
      failOnce('skills');
      return ['git-commit-helper', 'frontend-design'].map((name) => ({
        name,
        description: '',
        path: `~/.claude/skills/${name}/SKILL.md`,
      }));
    };
  }
  class ConfigFileDataService extends Disposable implements IFileDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    fileUrl: IFileDataService['fileUrl'] = (id) => `app://file/${id}`;
    upload: IFileDataService['upload'] = async () => {
      throw new Error('File uploads are unavailable in this visual fixture');
    };
    importFile: IFileDataService['importFile'] = async () => {
      throw new Error('File import is unavailable in this visual fixture');
    };
    readFile: IFileDataService['readFile'] = async () => {
      throw new Error('File read is unavailable in this visual fixture');
    };
    readImage: IFileDataService['readImage'] = async () => {
      throw new Error('Image read is unavailable in this visual fixture');
    };
  }
  class ConfigProviderDataService extends Disposable implements IProviderDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    listProviders: IProviderDataService['listProviders'] = async () => [
      { provider: 'claude', available: true, version: '2.1.329', command: 'claude' },
    ];
    listMcpServers: IProviderDataService['listMcpServers'] = async () => {
      failOnce('mcp');
      return scenario === 'empty'
        ? []
        : ['github', 'playwright-local'].map((name) => ({
            name,
            command: 'npx',
            args: ['-y', name],
            url: '',
            path: '~/.claude.json',
          }));
    };
    listModels: IProviderDataService['listModels'] = async () => [
      {
        id: 'claude-opus-4-6',
        name: 'claude-opus-4-6',
        description: '',
        isDefault: true,
        reasoningEfforts: ['low', 'medium', 'high'].map((id) => ({ id, description: '' })),
        defaultReasoningEffort: 'high',
        serviceTiers: [],
      },
    ];
  }
  class ConfigDaemonInfoDataService extends Disposable implements IDaemonInfoDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    getInfo: IDaemonInfoDataService['getInfo'] = async () => ({
      version: 'fixture',
      hostname: 'Super-MacBook-Pro.local',
      pid: 42,
      startedAt: new Date(timestamp),
    });
  }
  class ConfigAgentPresentationDataService
    extends Disposable
    implements IAgentPresentationDataService
  {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    readInspectorLayout: IAgentPresentationDataService['readInspectorLayout'] = () => undefined;
    writeInspectorLayout: IAgentPresentationDataService['writeInspectorLayout'] = () => {};
    readListDisplay: IAgentPresentationDataService['readListDisplay'] = () => undefined;
    writeListDisplay: IAgentPresentationDataService['writeListDisplay'] = () => {};
  }
  class ConfigAgentDraftDataService extends Disposable implements IAgentDraftDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    readDraft: IAgentDraftDataService['readDraft'] = (key) => drafts.get(key);
    writeDraft: IAgentDraftDataService['writeDraft'] = (key, value) => {
      drafts.set(key, value);
    };
    deleteDraft: IAgentDraftDataService['deleteDraft'] = (key) => {
      drafts.delete(key);
    };
  }
  const registry = configureLifecycle(new ServiceRegistry())
    .register(IAgentDataService, ConfigAgentDataService)
    .register(ISkillDataService, ConfigSkillDataService)
    .register(
      IAgentMemoryDataService,
      configMemoryAdapter(scenario === 'empty', () => failOnce('memory')),
    )
    .register(IAgentDraftDataService, ConfigAgentDraftDataService)
    .register(IAgentPresentationDataService, ConfigAgentPresentationDataService)
    .register(IDaemonInfoDataService, ConfigDaemonInfoDataService)
    .register(IProviderDataService, ConfigProviderDataService)
    .register(IFileDataService, ConfigFileDataService);
  const container = new InstantiationService(configureAgentFeature(registry));
  const feature = getService(container, IAgentService);
  await feature.loadProviderCatalog();
  await feature.refreshList('agents');
  await feature.refreshList('skills');
  const holds = new DisposableStore();
  holds.add(feature.openAgent(agent.agentId));
  await feature.loadProviderModels('claude');
  await feature.refreshRuntimeSkills('claude');
  await feature.refreshRuntimeMcp('claude');
  await feature.refreshMemory(agent.agentId);
  if (scenario !== 'empty') {
    await feature.selectMemory(agent.agentId, {
      kind: 'entry',
      path: 'feedback/pr-review-style.md',
    });
  }
  prepared = true;
  return {
    container,
    feature,
    agentId: agent.agentId,
    draftKey: feature.createDraft({ agentId: agent.agentId }),
    dispose() {
      holds.dispose();
      container.dispose();
    },
  };
}
export type AgentConfigFixture = Awaited<ReturnType<typeof prepareAgentConfigFixture>>;
