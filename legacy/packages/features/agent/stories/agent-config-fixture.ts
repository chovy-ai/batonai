import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Disposable, DisposableStore } from '@batonai/bedrock/dispose';
import {
  type AgentDraft,
  type AgentSession,
  type DelegationTask,
  IAgentDataService,
  IAgentDraftDataService,
  IAgentMemoryDataService,
  IAgentPresentationDataService,
  IAgentSessionDataService,
  IDaemonInfoDataService,
  IDelegationDataService,
  IFileDataService,
  type Interaction,
  IProviderDataService,
  ISessionDraftDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { configureDelegationBase } from '@batonai/delegation-base/register';
import { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { configureLifecycle } from '@batonai/infra/register';
import { ISessionBaseService } from '@batonai/session-base';
import { configureSessionBase } from '@batonai/session-base/register';
import { IAgentService } from '../src/agent/agent.interface';
import { configureAgentFeature } from '../src/register';
import { configAgent, configSkills, timestamp } from './agent-config-data';
import { configMemoryAdapter } from './agent-config-memory';

export async function prepareAgentConfigFixture(
  scenario:
    | 'default'
    | 'empty'
    | 'archived'
    | 'long'
    | 'failures'
    | 'chat'
    | 'chat-new'
    | 'delegation-approval'
    | 'delegation-question'
    | 'standalone-approval'
    | 'archived-approval' = 'default',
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
  const chat: AgentSession = {
    agentSessionId: 'chat-fixture',
    agentId: agent.agentId,
    title: '审查登录模块',
    archived: scenario === 'archived-approval',
    lastMessagePreview: '请核对重试流程',
    listSeq: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    provider: agent.provider,
    cwd: '/workspace/batonai',
    settings: {
      model: agent.model ?? '',
      reasoningEffort: agent.reasoningEffort ?? '',
      serviceTier: agent.serviceTier ?? '',
      permissionMode: 'default',
    },
    lastSeq: 0,
    pendingInteractions: 0,
    source: 'chat',
  };
  const delegationScenario = scenario.startsWith('delegation-');
  const delegation: DelegationTask = {
    taskId: 'delegation-fixture',
    parent: { kind: 'agent', id: chat.agentSessionId, agentId: agent.agentId },
    owner: { kind: 'agent', id: 'child-fixture', agentId: agent.agentId },
    target: { kind: 'agent', id: agent.agentId, name: agent.name },
    title: '核对错误恢复流程',
    status: scenario === 'delegation-question' ? 'waiting_answer' : 'waiting_approval',
    rounds: 1,
    lastMessagePreview: '已定位到重试入口，继续之前需要确认。',
    grantUses: 2,
    updatedAt: timestamp,
    interaction: {
      interactionId: 'interaction-fixture',
      turnId: 'child-turn',
      kind: scenario === 'delegation-question' ? 'question' : 'approval',
      status: 'pending',
      detached: false,
      createdAt: timestamp,
      request:
        scenario === 'delegation-question'
          ? {
              questions: [
                {
                  id: 'coverage',
                  header: '验证范围',
                  text: '需要覆盖哪些失败场景？',
                  options: [
                    { label: '网络超时', description: '检查请求重试与提示' },
                    { label: '凭证过期', description: '检查重新登录路径' },
                  ],
                  multiSelect: true,
                  allowOther: true,
                  secret: false,
                },
              ],
            }
          : {
              tool: 'shell',
              command: 'pnpm test --filter auth',
              cwd: chat.cwd,
              paths: [],
              reason: '运行登录模块的回归测试',
              input: {},
            },
    },
  };
  const standaloneApproval = scenario === 'standalone-approval' || scenario === 'archived-approval';
  const approval: Interaction = {
    interactionId: 'standalone-approval',
    turnId: 'approval-turn',
    kind: 'approval',
    status: 'pending',
    detached: false,
    createdAt: timestamp,
    request: {
      tool: 'Bash',
      command: 'echo ui-e2e',
      cwd: chat.cwd,
      paths: [],
      reason: '验证独立审批',
      input: { command: 'echo ui-e2e' },
    },
  };
  let receiveSession: Parameters<IAgentSessionDataService['subscribeSession']>[1] | undefined;
  let answerAttempts = 0;
  class ConfigAgentSessionDataService extends Disposable implements IAgentSessionDataService {
    declare readonly _serviceBrand: undefined;
    createSession: IAgentSessionDataService['createSession'] = async () => {
      throw new Error('No chat fixture');
    };
    listSessions: IAgentSessionDataService['listSessions'] = async (_agentId, archived) => ({
      sessions: scenario !== 'empty' && archived === chat.archived ? [chat] : [],
      listSeq: 0,
    });
    getSession: IAgentSessionDataService['getSession'] = async () => chat;
    getSnapshot: IAgentSessionDataService['getSnapshot'] = async () => ({
      session: chat,
      turns: standaloneApproval
        ? [
            {
              turn: { turnId: 'approval-turn', index: 1, status: 'running', startedAt: timestamp },
              messages: [],
              events: [],
              interactions: [approval],
            },
          ]
        : delegationScenario
          ? [
              {
                turn: {
                  turnId: 'parent-turn',
                  index: 1,
                  status: 'completed',
                  startedAt: timestamp,
                  completedAt: timestamp,
                },
                messages: [
                  {
                    messageId: 'message-fixture',
                    turnId: 'parent-turn',
                    role: 'user',
                    submissionId: 'submit-fixture',
                    text: '请让代码审查员核对错误恢复流程。',
                    files: [],
                    paths: [],
                    steered: false,
                    createdAt: timestamp,
                  },
                ],
                interactions: [],
                events: [
                  {
                    type: 'item.completed',
                    seq: 1,
                    turnId: 'parent-turn',
                    turnSeq: 1,
                    itemId: 'delegation-item',
                    final: true,
                    createdAt: timestamp,
                    firstSeq: 1,
                    firstAt: timestamp,
                    payload: {
                      itemId: 'delegation-item',
                      kind: 'delegation',
                      status: 'completed',
                      text: delegation.title,
                      sessionId: delegation.taskId,
                    },
                  },
                ],
              },
            ]
          : [],
      hasOlderTurns: false,
      lastSeq: delegationScenario ? 1 : 0,
      queue: { revision: 0, paused: false, submissionIds: [] },
      submissions: [],
    });
    listTurns: IAgentSessionDataService['listTurns'] = async () => ({
      turns: [],
      hasOlderTurns: false,
    });
    listEvents: IAgentSessionDataService['listEvents'] = async () => ({ events: [], lastSeq: 0 });
    getQueue: IAgentSessionDataService['getQueue'] = async () => ({
      queue: { revision: 0, paused: false, submissionIds: [] },
      submissions: [],
    });
    submit: IAgentSessionDataService['submit'] = async () => {
      throw new Error('No chat fixture');
    };
    steer: IAgentSessionDataService['steer'] = async () => {
      throw new Error('No chat fixture');
    };
    steerCurrent: IAgentSessionDataService['steerCurrent'] = async () => {
      throw new Error('No chat fixture');
    };
    interruptTurn: IAgentSessionDataService['interruptTurn'] = async () => {};
    answerInteraction: IAgentSessionDataService['answerInteraction'] = async (
      _agentId,
      agentSessionId,
      interactionId,
      answer,
    ) => {
      if (!standaloneApproval) {
        return;
      }
      answerAttempts++;
      if (answerAttempts === 1) {
        throw new Error('Approval request failed');
      }
      receiveSession?.({
        type: 'agent_session.events',
        agentSessionId,
        fromSeq: 1,
        toSeq: 1,
        events: [
          {
            type: 'interaction.resolved',
            seq: 1,
            turnId: approval.turnId,
            turnSeq: 1,
            itemId: '',
            final: true,
            createdAt: timestamp,
            firstSeq: 0,
            firstAt: timestamp,
            payload: { ...approval, interactionId, status: answer.status, answer },
          },
        ],
      });
    };
    updateQueue: IAgentSessionDataService['updateQueue'] = async () => ({
      revision: 0,
      paused: false,
      submissionIds: [],
    });
    updateSession: IAgentSessionDataService['updateSession'] = async () => {
      throw new Error('No chat fixture');
    };
    updateSettings: IAgentSessionDataService['updateSettings'] = async () => {
      throw new Error('No chat fixture');
    };
    setDirectory: IAgentSessionDataService['setDirectory'] = async () => {
      throw new Error('No chat fixture');
    };
    deleteSession: IAgentSessionDataService['deleteSession'] = async () => {};
    subscribeSessions: IAgentSessionDataService['subscribeSessions'] = () => ({
      ready: Promise.resolve(true),
      dispose() {},
    });
    subscribeSession: IAgentSessionDataService['subscribeSession'] = (_id, receive) => {
      receiveSession = receive;
      return {
        ready: Promise.resolve(true),
        dispose() {
          receiveSession = undefined;
        },
      };
    };
  }

  class ConfigHostFileService extends Disposable implements IHostFileService {
    declare readonly _serviceBrand: undefined;
    chooseDirectory: IHostFileService['chooseDirectory'] = async () => '/workspace/batonai';
    chooseWorkspaceResource: IHostFileService['chooseWorkspaceResource'] = async () => undefined;
    openDirectoryInEditor: IHostFileService['openDirectoryInEditor'] = async () => undefined;
    getPathForFile: IHostFileService['getPathForFile'] = () => undefined;
  }

  class ConfigDaemonStreamService extends Disposable implements IDaemonStreamService {
    declare readonly _serviceBrand: undefined;
    status: IDaemonStreamService['status'] = 'connected';
    start: IDaemonStreamService['start'] = () => {};
    onDidChangeStatus: IDaemonStreamService['onDidChangeStatus'] = () => ({ dispose() {} });
    onResync: IDaemonStreamService['onResync'] = () => ({ dispose() {} });
    subscribe: IDaemonStreamService['subscribe'] = () => ({
      ready: Promise.resolve(true),
      dispose() {},
    });
  }

  class ConfigSessionDraftDataService extends Disposable implements ISessionDraftDataService {
    declare readonly _serviceBrand: undefined;
    read: ISessionDraftDataService['read'] = () => undefined;
    save: ISessionDraftDataService['save'] = () => {};
    remove: ISessionDraftDataService['remove'] = () => {};
    readOutbox: ISessionDraftDataService['readOutbox'] = () => [];
    writeOutbox: ISessionDraftDataService['writeOutbox'] = () => {};
  }

  class ConfigDelegationDataService extends Disposable implements IDelegationDataService {
    declare readonly _serviceBrand: undefined;
    getTasks: IDelegationDataService['getTasks'] = async () =>
      delegationScenario ? [delegation] : [];
    listSummaries: IDelegationDataService['listSummaries'] = async () =>
      delegationScenario ? [{ parent: delegation.parent, running: 1, waiting: 1 }] : [];
    listTargets: IDelegationDataService['listTargets'] = async () => [delegation.target];
    listGrantUses: IDelegationDataService['listGrantUses'] = async () => [];
    answerQuestion: IDelegationDataService['answerQuestion'] = async () => {};
    answerApproval: IDelegationDataService['answerApproval'] = async () => {};
    subscribe: IDelegationDataService['subscribe'] = () => ({
      ready: Promise.resolve(true),
      dispose() {},
    });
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
  const withChat = registry
    .register(IDelegationDataService, ConfigDelegationDataService)
    .register(ISessionDraftDataService, ConfigSessionDraftDataService)
    .register(IDaemonStreamService, ConfigDaemonStreamService)
    .register(IHostFileService, ConfigHostFileService)
    .register(IAgentSessionDataService, ConfigAgentSessionDataService);
  const container = new InstantiationService(
    configureAgentFeature(configureDelegationBase(configureSessionBase(withChat))),
  );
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
  holds.add(feature.openChats(agent.agentId));
  getService(container, IDelegationBaseService).start();
  if (scenario === 'chat' || delegationScenario || standaloneApproval) {
    holds.add(feature.openChat(agent.agentId, chat.agentSessionId));
    await getService(container, ISessionBaseService).ready(`agent-session:${chat.agentSessionId}`);
  }
  if (scenario === 'chat-new') {
    holds.add(feature.openNewChat(agent.agentId));
    await feature.chooseChatDirectory(agent.agentId);
    getService(container, ISessionBaseService).setComposerText(
      `agent-chat-new:${agent.agentId}`,
      '请审查登录模块，重点检查错误恢复路径。',
    );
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
