import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { DisposableStore } from '@batonai/bedrock/dispose';
import {
  type Agent,
  type AgentDraft,
  IAgentDataService,
  IAgentDraftDataService,
  IAgentMemoryDataService,
  IAgentPresentationDataService,
  IAgentSessionDataService,
  IDaemonInfoDataService,
  IDelegationDataService,
  IFileDataService,
  IProviderDataService,
  ISessionDraftDataService,
  ISkillDataService,
  type ListDisplay,
  type MemoryEntry,
  type Skill,
} from '@batonai/data-service';
import { configureDelegationBase } from '@batonai/delegation-base/register';
import { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { configureLifecycle } from '@batonai/infra/register';
import { configureSessionBase } from '@batonai/session-base/register';
import { vi } from 'vitest';
import { IAgentService } from '../agent/agent.interface';
import { configureAgentFeature } from '../register';

export const instant = '2026-11-22T10:00:00Z';
export const version = '2026-11-22T10:00:00.123456789Z';
export const agent: Agent = {
  agentId: 'agent-1',
  name: 'Alpha',
  description: 'Review changes',
  avatar: 'emoji:🦊',
  provider: 'codex',
  instructions: 'Review',
  model: 'test-model',
  reasoningEffort: 'high',
  serviceTier: 'fast',
  permissionMode: 'default',
  customEnv: { EDITOR: 'code' },
  customArgs: ['--test'],
  mcpConfig: { mcpServers: { review: { command: 'review', args: [], env: {}, url: '' } } },
  conversationStarters: [{ label: 'Review', prompt: 'Review this patch' }],
  disabledRuntimeSkills: ['runtime-1'],
  skills: [{ skillId: 'skill-1', enabled: false }],
  createdAt: instant,
  updatedAt: instant,
};
export const skill: Skill = {
  skillId: 'skill-1',
  name: 'review-helper',
  description: 'Review changes',
  content: 'Review this patch',
  files: [{ path: 'references/checklist.md', content: 'Checklist' }],
  createdAt: instant,
  updatedAt: instant,
};
export const memory: MemoryEntry = {
  path: 'feedback/review.md',
  title: 'Review',
  description: 'Review changes',
  body: 'Body',
  document: '---\ntitle: Review\ndescription: Review changes\n---\nBody\n',
  size: 53,
  source: 'user',
  createdAt: instant,
  updatedAt: version,
};

interface Storage {
  readonly drafts: Map<string, AgentDraft>;
  readonly display: Partial<ListDisplay>;
}

export function createHarness(
  storage: Storage = { drafts: new Map(), display: {} },
  seedAgents: Agent[] = [agent],
) {
  const rows = new Map(seedAgents.map((item) => [item.agentId, item]));
  const getAgent = vi.fn<IAgentDataService['getAgent']>(async (id) => {
    const row = rows.get(id);
    if (!row) {
      throw new Error('Missing agent');
    }
    return row;
  });
  const data = {
    _serviceBrand: undefined,
    listAgents: vi.fn<IAgentDataService['listAgents']>(async (archived) =>
      [...rows.values()].filter((row) => Boolean(row.archivedAt) === archived),
    ),
    getAgent,
    createAgent: vi.fn<IAgentDataService['createAgent']>(async (input) => {
      const row = {
        ...agent,
        ...input,
        agentId: 'created-agent',
        skills: [],
        disabledRuntimeSkills: [],
      };
      rows.set(row.agentId, row);
      return row;
    }),
    updateAgent: vi.fn<IAgentDataService['updateAgent']>(async (id, input) => {
      const row: Agent = { ...(await getAgent(id)), ...input };
      rows.set(id, row);
      return row;
    }),
    archiveAgent: vi.fn<IAgentDataService['archiveAgent']>(async (id) => {
      const row: Agent = { ...(await getAgent(id)), archivedAt: instant };
      rows.set(id, row);
      return row;
    }),
    restoreAgent: vi.fn<IAgentDataService['restoreAgent']>(async (id) => {
      const row: Agent = { ...(await getAgent(id)), archivedAt: undefined };
      rows.set(id, row);
      return row;
    }),
  };
  const skillData = {
    _serviceBrand: undefined,
    listSkills: vi.fn<ISkillDataService['listSkills']>(async () => [
      {
        skill,
        agents: [...rows.values()]
          .filter((row) => row.skills.some((item) => item.skillId === skill.skillId))
          .map(({ agentId, name }) => ({ agentId, name })),
      },
    ]),
    getSkill: vi.fn<ISkillDataService['getSkill']>().mockResolvedValue(skill),
    createSkill: vi.fn<ISkillDataService['createSkill']>().mockResolvedValue(skill),
    updateSkill: vi.fn<ISkillDataService['updateSkill']>(async (_, patch) => ({
      ...skill,
      ...patch,
    })),
    deleteSkill: vi.fn<ISkillDataService['deleteSkill']>().mockResolvedValue(undefined),
    setAgentSkills: vi.fn<ISkillDataService['setAgentSkills']>(async (id, ids) => {
      const row = await getAgent(id);
      const next = {
        ...row,
        skills: ids.map((skillId) => ({
          skillId,
          enabled: row.skills.find((link) => link.skillId === skillId)?.enabled ?? true,
        })),
      };
      rows.set(id, next);
      return next;
    }),
    setAgentSkillEnabled: vi.fn<ISkillDataService['setAgentSkillEnabled']>(
      async (id, skillId, enabled) => {
        const row = await getAgent(id);
        const next = {
          ...row,
          skills: row.skills.map((item) =>
            item.skillId === skillId ? { skillId, enabled } : item,
          ),
        };
        rows.set(id, next);
        return next;
      },
    ),
    setDisabledRuntimeSkills: vi.fn<ISkillDataService['setDisabledRuntimeSkills']>(
      async (id, names) => {
        const next = { ...(await getAgent(id)), disabledRuntimeSkills: names };
        rows.set(id, next);
        return next;
      },
    ),
    listRuntimeSkills: vi
      .fn<ISkillDataService['listRuntimeSkills']>()
      .mockResolvedValue([{ name: 'runtime-1', description: 'Provider skill', path: '/runtime' }]),
  };
  const memoryData = {
    _serviceBrand: undefined,
    getMemoryIndex: vi
      .fn<IAgentMemoryDataService['getMemoryIndex']>()
      .mockResolvedValue({ index: 'MEMORY.md', root: '/tmp/memory' }),
    listMemory: vi.fn<IAgentMemoryDataService['listMemory']>().mockResolvedValue([memory]),
    readMemory: vi.fn<IAgentMemoryDataService['readMemory']>().mockResolvedValue(memory),
    searchMemory: vi.fn<IAgentMemoryDataService['searchMemory']>().mockResolvedValue([]),
    writeMemory: vi.fn<IAgentMemoryDataService['writeMemory']>(),
    writeMemoryDocument: vi.fn<IAgentMemoryDataService['writeMemoryDocument']>(
      async (_, path, document) => ({
        ...memory,
        path,
        document,
        updatedAt: '2026-11-22T10:00:01Z',
      }),
    ),
    deleteMemory: vi.fn<IAgentMemoryDataService['deleteMemory']>().mockResolvedValue(undefined),
    listTrash: vi.fn<IAgentMemoryDataService['listTrash']>().mockResolvedValue([]),
    readTrash: vi.fn<IAgentMemoryDataService['readTrash']>().mockResolvedValue(memory),
    restoreMemory: vi.fn<IAgentMemoryDataService['restoreMemory']>().mockResolvedValue(memory),
    clearMemory: vi.fn<IAgentMemoryDataService['clearMemory']>().mockResolvedValue(undefined),
  };
  const providers = {
    _serviceBrand: undefined,
    listProviders: vi.fn<IProviderDataService['listProviders']>().mockResolvedValue([
      { provider: 'codex', available: true, version: 'test', command: 'codex app-server' },
      { provider: 'claude', available: false, version: '', command: 'claude' },
    ]),
    listModels: vi.fn<IProviderDataService['listModels']>().mockResolvedValue([]),
    listMcpServers: vi.fn<IProviderDataService['listMcpServers']>().mockResolvedValue([]),
  };
  const daemon = {
    _serviceBrand: undefined,
    getInfo: vi.fn<IDaemonInfoDataService['getInfo']>().mockResolvedValue({
      version: 'test',
      hostname: 'baton-dev',
      pid: 42,
      startedAt: new Date(instant),
    }),
  };
  const drafts = {
    _serviceBrand: undefined,
    readDraft: vi.fn<IAgentDraftDataService['readDraft']>((key) => storage.drafts.get(key)),
    writeDraft: vi.fn<IAgentDraftDataService['writeDraft']>((key, value) => {
      storage.drafts.set(key, value);
    }),
    deleteDraft: vi.fn<IAgentDraftDataService['deleteDraft']>((key) => {
      storage.drafts.delete(key);
    }),
  };
  const presentation: IAgentPresentationDataService = {
    _serviceBrand: undefined,
    readInspectorLayout: vi.fn(),
    writeInspectorLayout: vi.fn(),
    readListDisplay: (list) => storage.display[list],
    writeListDisplay: (list, display) => {
      storage.display[list] = display;
    },
  };
  const files = {
    _serviceBrand: undefined,
    upload: vi.fn<IFileDataService['upload']>().mockResolvedValue({
      fileId: 'uploaded',
      name: 'avatar.png',
      mimeType: 'image/png',
      size: 1,
    }),
    importFile: vi.fn<IFileDataService['importFile']>(),
    fileUrl: vi.fn((fileId: string) => `app://file/${fileId}`),
    readFile: vi.fn<IFileDataService['readFile']>(),
    readImage: vi.fn<IFileDataService['readImage']>(),
  };
  const registry = configureLifecycle(new ServiceRegistry())
    .registerInstance(IAgentDataService, data)
    .registerInstance(ISkillDataService, skillData)
    .registerInstance(IAgentMemoryDataService, memoryData)
    .registerInstance(IAgentDraftDataService, drafts)
    .registerInstance(IAgentPresentationDataService, presentation)
    .registerInstance(IProviderDataService, providers)
    .registerInstance(IDaemonInfoDataService, daemon)
    .registerInstance(IFileDataService, files);
  const withChat = registry
    .registerInstance(IDelegationDataService, {
      _serviceBrand: undefined,
      getTasks: async () => [],
      listSummaries: async () => [],
      listTargets: async () => [],
      listGrantUses: async () => [],
      answerQuestion: async () => {},
      answerApproval: async () => {},
      subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
    })
    .registerInstance(ISessionDraftDataService, {
      _serviceBrand: undefined,
      read: () => undefined,
      save: () => {},
      remove: () => {},
      readOutbox: () => [],
      writeOutbox: () => {},
    })
    .registerInstance(IDaemonStreamService, {
      _serviceBrand: undefined,
      status: 'connected',
      start() {},
      onDidChangeStatus: () => ({ dispose() {} }),
      onResync: () => ({ dispose() {} }),
      subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
      dispose() {},
    })
    .registerInstance(IHostFileService, {
      _serviceBrand: undefined,
      chooseDirectory: async () => undefined,
      chooseWorkspaceResource: async () => undefined,
      openDirectoryInEditor: async () => undefined,
      getPathForFile: () => undefined,
    })
    .registerInstance(IAgentSessionDataService, {
      _serviceBrand: undefined,
      createSession: async () => {
        throw new Error('No chat fixture');
      },
      listSessions: async () => ({ sessions: [], listSeq: 0 }),
      getSession: async () => {
        throw new Error('No chat fixture');
      },
      getSnapshot: async () => {
        throw new Error('No chat fixture');
      },
      listTurns: async () => ({ turns: [], hasOlderTurns: false }),
      listEvents: async () => ({ events: [], lastSeq: 0 }),
      getQueue: async () => ({
        queue: { revision: 0, paused: false, submissionIds: [] },
        submissions: [],
      }),
      submit: async () => {
        throw new Error('No chat fixture');
      },
      steer: async () => {
        throw new Error('No chat fixture');
      },
      steerCurrent: async () => {
        throw new Error('No chat fixture');
      },
      interruptTurn: async () => {},
      answerInteraction: async () => {},
      updateQueue: async () => ({ revision: 0, paused: false, submissionIds: [] }),
      updateSession: async () => {
        throw new Error('No chat fixture');
      },
      updateSettings: async () => {
        throw new Error('No chat fixture');
      },
      setDirectory: async () => {
        throw new Error('No chat fixture');
      },
      deleteSession: async () => {},
      subscribeSessions: () => ({ ready: Promise.resolve(true), dispose() {} }),
      subscribeSession: () => ({ ready: Promise.resolve(true), dispose() {} }),
    });
  const container = new InstantiationService(
    configureAgentFeature(configureDelegationBase(configureSessionBase(withChat))),
  );
  const feature = getService(container, IAgentService);
  const holds = new DisposableStore();
  return {
    container,
    feature,
    holds,
    data,
    skillData,
    memoryData,
    providers,
    daemon,
    drafts,
    storage,
    rows,
    files,
    dispose() {
      holds.dispose();
      container.dispose();
    },
  };
}
