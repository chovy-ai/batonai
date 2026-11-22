import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';
import type {
  Agent,
  AgentDraft,
  AgentInput,
  AgentProvider,
  AgentStatus,
  ListDisplay,
  ListedSkill,
  McpServer,
  MemoryEntry,
  MemoryHit,
  MemoryIndex,
  MemoryTrashEntry,
  Provider,
  ProviderModel,
  ProviderRuntime,
  RuntimeSkill,
  Skill,
} from '@batonai/data-service';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';
export interface AgentError {
  readonly code?: number;
  readonly message: string;
  readonly traceId?: string;
}

export interface ILoadModel {
  readonly status: LoadStatus;
  readonly error?: AgentError;
}

export interface IAgentListModel extends ILoadModel {
  readonly agents: ReadonlyMap<string, Agent>;
  readonly scope: ListDisplay['agents']['scope'];
  readonly display: ListDisplay['agents'];
  readonly query: string;
  readonly ids: readonly string[];
  readonly activeIds: readonly string[];
  readonly archivedCount: number;
  readonly statuses: ReadonlyMap<string, AgentStatus>;
}

export interface ISkillListModel extends ILoadModel {
  readonly skills: ReadonlyMap<string, ListedSkill>;
  readonly display: ListDisplay['skills'];
  readonly query: string;
  readonly ids: readonly string[];
}

export interface IProviderCatalogModel {
  readonly providers: readonly ProviderRuntime[];
  readonly hostname: string;
  readonly providerLoad: ILoadModel;
  readonly hostnameLoad: ILoadModel;
  readonly models: ReadonlyMap<Provider, readonly ProviderModel[]>;
  readonly modelLoads: ReadonlyMap<Provider, ILoadModel>;
}

export interface IRuntimeSkillsModel extends ILoadModel {
  readonly skills: readonly RuntimeSkill[];
}

export type AgentInputErrors = Readonly<
  Partial<Record<'provider' | 'name' | 'description' | 'conversationStarters', string>>
>;
export type AvatarInput = { readonly emoji: string } | { readonly file: File };
export interface IAgentDraftModel {
  readonly key: string;
  readonly draft: AgentDraft;
  readonly step: 1 | 2 | 3;
  readonly dirty: boolean;
  readonly creating: boolean;
  readonly uploadingAvatar: boolean;
  readonly errors: AgentInputErrors;
  readonly error?: AgentError;
  readonly createdAgentId?: string;
  readonly skillError?: AgentError;
}

export type AgentAutosaveInput = Pick<
  AgentInput,
  | 'name'
  | 'description'
  | 'avatar'
  | 'provider'
  | 'model'
  | 'reasoningEffort'
  | 'serviceTier'
  | 'permissionMode'
  | 'conversationStarters'
>;
export interface IAutosaveModel {
  readonly input: AgentAutosaveInput;
  readonly saving: boolean;
  readonly pending: boolean;
  readonly errors: AgentInputErrors;
  readonly error?: AgentError;
}

export interface IEditDraftModel<Value = unknown> {
  readonly value: Value | undefined;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly error?: AgentError;
}

export interface McpServerEdit {
  readonly originalName?: string;
  readonly name: string;
  readonly server: McpServer;
}
export interface AgentEditValues {
  readonly instructions: string;
  readonly customEnv: NonNullable<AgentInput['customEnv']>;
  readonly customArgs: NonNullable<AgentInput['customArgs']>;
  readonly mcpServer: McpServerEdit;
}

export interface IAgentEditModel extends ILoadModel {
  readonly autosave: IAutosaveModel;
  readonly instructions: IEditDraftModel<AgentEditValues['instructions']>;
  readonly customEnv: IEditDraftModel<AgentEditValues['customEnv']>;
  readonly customArgs: IEditDraftModel<AgentEditValues['customArgs']>;
  readonly mcpServer: IEditDraftModel<McpServerEdit>;
}

export type MemorySelection =
  | { readonly kind: 'index' }
  | { readonly kind: 'entry'; readonly path: string }
  | { readonly kind: 'trash'; readonly trashPath: string };

export interface IAgentMemoryModel extends ILoadModel {
  readonly index?: MemoryIndex;
  readonly entries: readonly MemoryEntry[];
  readonly trash: readonly MemoryTrashEntry[];
  readonly categories: ReadonlyMap<string, readonly MemoryEntry[]>;
  readonly selected: MemorySelection;
  readonly selectedEntry?: MemoryEntry;
  readonly selectionLoad: ILoadModel;
  readonly document: string;
  readonly documentBytes: number;
  readonly baseUpdatedAt?: string;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly conflict: boolean;
  readonly query: string;
  readonly hits: readonly MemoryHit[];
  readonly searchLoad: ILoadModel;
}

export interface ISkillModel extends ILoadModel {
  readonly skill?: Skill;
  readonly files: ReadonlyMap<string, string>;
  readonly added: ReadonlySet<string>;
  readonly removed: ReadonlySet<string>;
  readonly saving: boolean;
  readonly dirtyCount: number;
}

export interface AddSkillResult {
  readonly succeeded: readonly string[];
  readonly failed: readonly {
    readonly agentId: string;
    readonly name: string;
    readonly error: AgentError;
  }[];
}

export interface AgentNotice {
  readonly agentId?: string;
  readonly skillId?: string;
  readonly draftKey?: string;
  readonly error: AgentError;
}

/** Owns resident lists and route-held editors. Commands persist through data services, serialize agent writes by ID and report failures through model state and onError. */
export interface IAgentService extends BrandedService {
  readonly agents: IAgentListModel;
  readonly skills: ISkillListModel;
  readonly providers: IProviderCatalogModel;
  readonly onError: Event<[AgentNotice]>;
  readonly onDidAutosave: Event<[agentId: string]>;

  loadProviderCatalog(): Promise<void>;
  loadProviderModels(provider: Provider): Promise<void>;
  runtimeSkills(provider: AgentProvider): IRuntimeSkillsModel;
  refreshRuntimeSkills(provider: AgentProvider): Promise<void>;

  openList(list: keyof ListDisplay): IDisposable;
  refreshList(list: keyof ListDisplay): Promise<void>;
  setAgentScope(scope: IAgentListModel['scope']): void;
  setListDisplay<K extends keyof ListDisplay>(list: K, display: ListDisplay[K]): void;
  setListQuery(list: keyof ListDisplay, query: string): void;

  agent(agentId: string): Agent | undefined;
  openAgent(agentId: string): IDisposable;
  edit(agentId: string): IAgentEditModel | undefined;
  update(agentId: string, input: AgentAutosaveInput): void;
  retryUpdate(agentId: string): void;
  setEditDraft<K extends keyof AgentEditValues>(
    agentId: string,
    field: K,
    value: AgentEditValues[K],
  ): void;
  discardEditDraft(agentId: string, field: keyof AgentEditValues): void;
  saveInstructions(agentId: string): Promise<void>;
  saveCustomEnv(agentId: string): Promise<void>;
  saveCustomArgs(agentId: string): Promise<void>;
  saveMcpServer(agentId: string): Promise<void>;
  removeMcpServer(agentId: string, name: string): Promise<void>;
  archive(agentId: string): Promise<void>;
  restore(agentId: string): Promise<void>;
  avatarUrl(avatar: string): string | undefined;
  setAvatar(agentId: string, avatar: AvatarInput): Promise<void>;
  setSkills(agentId: string, skillIds: readonly string[]): Promise<void>;
  setSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<void>;
  setRuntimeSkillEnabled(agentId: string, name: string, enabled: boolean): Promise<void>;

  createDraft(from?: { agentId: string }): string;
  restoreDraft(key: string): IAgentDraftModel;
  draft(key: string): IAgentDraftModel | undefined;
  updateDraft(key: string, patch: Partial<AgentDraft>): void;
  advanceDraft(key: string): boolean;
  setDraftAvatar(key: string, avatar: AvatarInput): Promise<void>;
  submitDraft(key: string): Promise<string>;
  discardDraft(key: string): void;

  memory(agentId: string): IAgentMemoryModel | undefined;
  openMemory(agentId: string): IDisposable;
  selectMemory(agentId: string, selection: MemorySelection): Promise<void>;
  reloadMemory(agentId: string): Promise<void>;
  setMemoryDocument(agentId: string, document: string): void;
  saveMemory(agentId: string, overwrite?: boolean): Promise<void>;
  deleteMemory(agentId: string, path: string): Promise<void>;
  restoreMemory(agentId: string, trashPath: string): Promise<void>;
  clearMemory(agentId: string): Promise<void>;
  searchMemory(agentId: string, query: string): Promise<void>;

  skill(skillId: string): ISkillModel | undefined;
  openSkill(skillId: string): IDisposable;
  createSkill(name: string, description: string): Promise<string>;
  editSkillFile(skillId: string, path: string, content: string): void;
  addSkillFile(skillId: string, path: string): void;
  removeSkillFile(skillId: string, path: string): void;
  saveSkill(skillId: string): Promise<void>;
  discardSkill(skillId: string): void;
  deleteSkill(skillId: string): Promise<void>;
  addSkillToAgents(skillId: string, agentIds: readonly string[]): Promise<AddSkillResult>;
}

export const IAgentService = createServiceId<IAgentService>()('agentService');
