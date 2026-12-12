import { IInstantiationService } from '@batonai/bedrock/di';
import {
  Disposable,
  DisposableStore,
  type IDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import type { SubmitItem } from '@batonai/data-service';
import {
  type AgentDraft,
  type AgentInspectorLayout,
  type AgentProvider,
  IAgentPresentationDataService,
  IFileDataService,
  ISkillDataService,
  type ListDisplay,
  type Provider,
} from '@batonai/data-service';
import { observable, reaction, runInAction } from 'mobx';
import type {
  AddSkillResult,
  AgentAutosaveInput,
  AgentEditValues,
  AgentExecutionChange,
  AgentNotice,
  AvatarInput,
  IAgentListModel,
  IAgentService,
  IProviderCatalogModel,
  ISkillListModel,
  MemorySelection,
} from '../agent.interface';
import { AgentChatManager } from './agent-chat-manager';
import { AgentDraftManager } from './agent-draft-manager';
import { AgentEditManager } from './agent-edit-manager';
import { AgentInputError, agentError } from './agent-error';
import { environmentEntries, parseMcpServer } from './agent-form-input';
import { AgentListManager } from './agent-list-manager';
import { AgentListModel } from './agent-list-model';
import { AgentMemoryManager } from './agent-memory-manager';
import { CatalogManager } from './catalog-manager';
import { agentCoreMessages } from './i18n';
import { SkillListModel } from './skill-list-model';
import { SkillManager } from './skill-manager';

type List = keyof ListDisplay;
export class AgentService extends Disposable implements IAgentService {
  static readonly deps = [
    IInstantiationService,
    IAgentPresentationDataService,
    IFileDataService,
    ISkillDataService,
  ] as const;
  declare readonly _serviceBrand: undefined;

  private readonly errors = this._register(new Emitter<[AgentNotice]>());
  readonly onError = this.errors.event;
  private readonly autosaves = this._register(new Emitter<[agentId: string]>());
  readonly onDidAutosave = this.autosaves.event;
  private readonly chatManager: AgentChatManager;
  private readonly catalog: CatalogManager;
  private readonly agentList: AgentListManager;
  private readonly skillList: SkillManager;
  private readonly editors: AgentEditManager;
  private readonly drafts: AgentDraftManager;
  private readonly memories: AgentMemoryManager;
  private readonly listModels: { [K in List]: { display: ListDisplay[K]; query: string } };
  private readonly holds = { agents: 0, skills: 0 };
  private readonly inspector = observable.box<AgentInspectorLayout>(
    { open: true, width: 320 },
    { deep: false },
  );
  private restoredInspector = false;
  private readonly opened = new Set<List>();
  readonly agents: IAgentListModel;
  readonly skills: ISkillListModel;
  readonly providers: IProviderCatalogModel;

  constructor(
    instantiation: IInstantiationService,
    private readonly presentation: IAgentPresentationDataService,
    private readonly files: IFileDataService,
    private readonly skillData: ISkillDataService,
  ) {
    super();
    this.chatManager = this._register(instantiation.createInstance(AgentChatManager));
    const report = (notice: AgentNotice) => this.errors.fire(notice);
    this.catalog = this._register(instantiation.createInstance(CatalogManager, report));
    const agents = new AgentListModel(this.catalog.model);
    const skills = new SkillListModel();
    this.agentList = this._register(instantiation.createInstance(AgentListManager, agents, report));
    this.skillList = this._register(instantiation.createInstance(SkillManager, skills, report));
    this.editors = this._register(
      instantiation.createInstance(AgentEditManager, this.agentList, report, (agentId) =>
        this.autosaves.fire(agentId),
      ),
    );
    this.drafts = this._register(
      instantiation.createInstance(
        AgentDraftManager,
        this.agentList,
        this.catalog.model,
        () => this.skillList.refresh(),
        report,
      ),
    );
    this.memories = this._register(
      instantiation.createInstance(AgentMemoryManager, this.agentList, report),
    );
    this.listModels = { agents, skills };
    this.agents = agents;
    this.skills = skills;
    this.providers = this.catalog.model;
  }

  chats(id: string) {
    return this.chatManager.list(id);
  }
  newChat(id: string) {
    return this.chatManager.draft(id);
  }
  chatDraftPreview(agentId: string, sessionId?: string) {
    return this.chatManager.draftPreview(agentId, sessionId);
  }
  openChats(id: string) {
    return this.chatManager.openList(id);
  }
  openChat(agentId: string, id: string) {
    return this.chatManager.open(agentId, id);
  }
  openNewChat(id: string) {
    return this.chatManager.openNew(id);
  }
  chatSession(id: string) {
    return this.chatManager.session(id);
  }
  isChatMissing(id: string): boolean {
    return this.chatManager.isMissing(id);
  }
  retryChat(id: string): void {
    this.chatManager.retry(id);
  }
  chooseChatDirectory(id: string) {
    return this.chatManager.chooseDirectory(id);
  }
  startChat(id: string, cwd: string, item?: SubmitItem, createAgain?: boolean) {
    return this.chatManager.startChat(id, cwd, item, createAgain);
  }
  setChatQuote(sessionId: string, text: string): void {
    this.chatManager.setQuote(sessionId, text);
  }
  renameChat(agentId: string, id: string, title: string): void {
    void this.chatManager.change(agentId, id, { title });
  }
  archiveChat(agentId: string, id: string, archived: boolean): Promise<string | undefined> {
    return this.chatManager.change(agentId, id, { archived });
  }
  deleteChat(agentId: string, id: string): void {
    void this.chatManager.remove(agentId, id);
  }
  showArchivedChats(agentId: string, archived: boolean): void {
    this.chatManager.setArchived(agentId, archived);
  }
  loadProviderCatalog() {
    return this.catalog.load();
  }
  loadProviderModels(provider: Provider) {
    return this.catalog.loadModels(provider);
  }
  runtimeMcp(provider: AgentProvider) {
    return this.catalog.runtimeMcp(provider);
  }
  refreshRuntimeMcp(provider: AgentProvider) {
    return this.catalog.refreshRuntimeMcp(provider);
  }
  runtimeSkills(provider: AgentProvider) {
    return this.catalog.runtimeSkills(provider);
  }
  refreshRuntimeSkills(provider: AgentProvider) {
    return this.catalog.refreshRuntimeSkills(provider);
  }

  openList(list: List): IDisposable {
    this.holds[list] += 1;
    if (!this.opened.has(list)) {
      this.opened.add(list);
      this.restoreDisplay(list);
    }
    const model = list === 'agents' ? this.agents : this.skills;
    if (model.status === 'idle' || model.status === 'error') {
      void this.refreshList(list);
    }
    return makeSafeDisposable(() => {
      this.holds[list] -= 1;
      if (this.holds[list] === 0) {
        this.setListQuery(list, '');
      }
    });
  }

  refreshList(list: List): Promise<void> {
    return list === 'agents' ? this.agentList.refresh() : this.skillList.refresh();
  }

  setAgentScope(scope: IAgentListModel['scope']): void {
    this.setListDisplay('agents', { ...this.agents.display, scope });
  }

  setListDisplay<K extends List>(list: K, display: ListDisplay[K]): void {
    runInAction(() => {
      this.listModels[list].display = display;
    });
    try {
      this.presentation.writeListDisplay(list, display);
    } catch (cause) {
      this.errors.fire({ error: agentError(cause) });
    }
  }

  setListQuery(list: List, query: string): void {
    runInAction(() => {
      this.listModels[list].query = query;
    });
  }

  agent(agentId: string) {
    return this.agents.agents.get(agentId);
  }
  get inspectorLayout(): AgentInspectorLayout {
    return this.inspector.get();
  }

  setInspectorLayout(change: Partial<AgentInspectorLayout>): void {
    const layout = { ...this.inspectorLayout, ...change };
    runInAction(() => this.inspector.set(layout));
    try {
      this.presentation.writeInspectorLayout(layout);
    } catch (cause) {
      this.errors.fire({ error: agentError(cause) });
    }
  }

  openAgent(agentId: string) {
    if (!this.restoredInspector) {
      this.restoredInspector = true;
      try {
        const layout = this.presentation.readInspectorLayout();
        if (layout) {
          runInAction(() => this.inspector.set(layout));
        }
      } catch (cause) {
        this.errors.fire({ error: agentError(cause) });
      }
    }
    const holds = new DisposableStore();
    holds.add(this.editors.open(agentId));
    holds.add(this.memories.open(agentId));
    holds.add({
      dispose: reaction(
        () => this.agent(agentId)?.provider,
        (provider) => {
          if (provider && provider !== 'scripted') {
            void this.loadProviderModels(provider);
            void this.refreshRuntimeMcp(provider);
          }
        },
        { fireImmediately: true },
      ),
    });
    return holds;
  }
  edit(agentId: string) {
    return this.editors.get(agentId)?.model;
  }

  update(agentId: string, input: AgentAutosaveInput): void {
    this.editors.update(agentId, input);
  }

  updateExecution(
    target: { agentId: string } | { draftKey: string },
    [field, value]: AgentExecutionChange,
    quiet = false,
  ): void {
    const reset =
      field === 'provider'
        ? { model: '', reasoningEffort: '', serviceTier: '' }
        : field === 'model'
          ? { reasoningEffort: '', serviceTier: '' }
          : {};
    if ('draftKey' in target) {
      if (field === 'provider') {
        this.updateDraft(target.draftKey, { provider: value, input: reset });
      } else {
        this.updateDraft(target.draftKey, { input: { ...reset, [field]: value } });
      }
    } else {
      this.editors.update(target.agentId, { ...reset, [field]: value }, quiet);
    }
    if (field === 'provider' && value !== 'scripted') {
      void this.loadProviderModels(value);
    }
  }

  retryUpdate(agentId: string): void {
    this.editors.get(agentId)?.autosave.retry();
  }

  setEditDraft<K extends keyof AgentEditValues>(
    agentId: string,
    field: K,
    value: AgentEditValues[K],
  ): void {
    this.editors.setDraft(agentId, field, value);
  }

  discardEditDraft(agentId: string, field: keyof AgentEditValues): void {
    this.editors.discard(agentId, field);
  }

  saveInstructions(agentId: string) {
    return this.editors.save(agentId, 'instructions');
  }
  stageCustomEnv(
    agentId: string,
    rows: readonly { key: string; value: string }[],
  ): string | undefined {
    const env = this.parseEnvironment(rows);
    if (typeof env === 'string') {
      return env;
    }
    this.setEditDraft(agentId, 'customEnv', env);
    return undefined;
  }

  parseEnvironment(rows: readonly { key: string; value: string }[]) {
    return environmentEntries(rows);
  }

  parseMcpServer(json: string) {
    return parseMcpServer(json);
  }

  saveCustomEnv(agentId: string) {
    return this.editors.save(agentId, 'customEnv');
  }
  saveCustomArgs(agentId: string) {
    return this.editors.save(agentId, 'customArgs');
  }
  saveMcpServer(agentId: string) {
    return this.editors.save(agentId, 'mcpServer');
  }

  removeMcpServer(agentId: string, name: string): Promise<void> {
    return this.command(agentId, () => this.editors.removeMcpServer(agentId, name));
  }

  archive(agentId: string): Promise<void> {
    return this.command(agentId, () => this.agentList.changeArchive(agentId, true));
  }

  restore(agentId: string): Promise<void> {
    return this.command(agentId, () => this.agentList.changeArchive(agentId, false));
  }

  avatarUrl(avatar: string): string | undefined {
    return avatar && !avatar.startsWith('emoji:') ? this.files.fileUrl(avatar) : undefined;
  }

  setAvatar(agentId: string, avatar: AvatarInput): Promise<void> {
    return this.command(agentId, () =>
      this.editors.saveAvatar(agentId, () => this.resolveAvatar(avatar)),
    );
  }

  async addSkills(agentId: string, skillIds: readonly string[]): Promise<void> {
    await this.command(agentId, () =>
      this.agentList.write(agentId, (agent) =>
        this.skillData.setAgentSkills(agentId, [
          ...new Set([...agent.skills.map(({ skillId }) => skillId), ...skillIds]),
        ]),
      ),
    );
    await this.skillList.refresh();
  }

  async setSkills(agentId: string, skillIds: readonly string[]): Promise<void> {
    await this.command(agentId, () =>
      this.agentList.write(agentId, () => this.skillData.setAgentSkills(agentId, skillIds)),
    );
    await this.skillList.refresh();
  }

  async setSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<void> {
    await this.command(agentId, () =>
      this.agentList.write(agentId, () =>
        this.skillData.setAgentSkillEnabled(agentId, skillId, enabled),
      ),
    );
    await this.skillList.refresh();
  }

  setRuntimeSkillEnabled(agentId: string, name: string, enabled: boolean): Promise<void> {
    return this.command(agentId, () =>
      this.agentList.write(agentId, (agent) => {
        const disabled = new Set(agent.disabledRuntimeSkills);
        if (enabled) {
          disabled.delete(name);
        } else {
          disabled.add(name);
        }
        return this.skillData.setDisabledRuntimeSkills(agentId, [...disabled]);
      }),
    );
  }

  createDraft(from?: { agentId: string }) {
    return this.drafts.create(from);
  }
  restoreDraft(key: string) {
    return this.drafts.restore(key);
  }
  draft(key: string) {
    return this.drafts.get(key);
  }
  updateDraft(key: string, patch: Partial<AgentDraft>) {
    this.drafts.update(key, patch);
  }
  advanceDraft(key: string) {
    return this.drafts.advance(key);
  }
  setDraftAvatar(key: string, avatar: AvatarInput) {
    return this.drafts.setAvatar(key, () => this.resolveAvatar(avatar));
  }
  submitDraft(key: string) {
    return this.drafts.submit(key);
  }
  discardDraft(key: string) {
    this.drafts.discard(key);
  }

  memory(agentId: string) {
    return this.memories.get(agentId);
  }
  openMemory(agentId: string) {
    return this.memories.open(agentId);
  }
  selectMemory(agentId: string, selection: MemorySelection) {
    return this.memories.select(agentId, selection);
  }
  refreshMemory(agentId: string) {
    return this.memories.refreshOnOpen(agentId);
  }

  reloadMemory(agentId: string) {
    return this.memories.reload(agentId);
  }
  setMemoryDocument(agentId: string, document: string) {
    this.memories.setDocument(agentId, document);
  }
  discardMemoryDocument(agentId: string): void {
    this.memories.discardDocument(agentId);
  }
  saveMemory(agentId: string, overwrite?: boolean) {
    return this.memories.save(agentId, overwrite);
  }
  deleteMemory(agentId: string, path: string) {
    return this.memories.delete(agentId, path);
  }
  restoreMemory(agentId: string, trashPath: string) {
    return this.memories.restore(agentId, trashPath);
  }
  clearMemory(agentId: string) {
    return this.memories.clear(agentId);
  }
  searchMemory(agentId: string, query: string) {
    return this.memories.search(agentId, query);
  }

  skill(skillId: string) {
    return this.skillList.get(skillId);
  }
  openSkill(skillId: string) {
    return this.skillList.open(skillId);
  }
  createSkill(name: string, description: string) {
    return this.skillList.create(name, description);
  }
  selectSkillFile(skillId: string, path?: string) {
    this.skillList.selectFile(skillId, path);
  }
  editSkillFile(skillId: string, path: string, content: string) {
    this.skillList.editFile(skillId, path, content);
  }
  addSkillFile(skillId: string, path: string) {
    this.skillList.addFile(skillId, path);
  }
  removeSkillFile(skillId: string, path: string) {
    this.skillList.removeFile(skillId, path);
  }
  saveSkill(skillId: string) {
    return this.skillList.save(skillId);
  }
  discardSkill(skillId: string) {
    this.skillList.discard(skillId);
  }

  async deleteSkill(skillId: string): Promise<void> {
    await this.skillList.delete(skillId);
    if (
      [...this.agents.agents.values()].some((agent) =>
        agent.skills.some((skill) => skill.skillId === skillId),
      )
    ) {
      await this.agentList.refresh();
    }
  }

  async addSkillToAgents(skillId: string, agentIds: readonly string[]): Promise<AddSkillResult> {
    const succeeded: string[] = [];
    const failed: AddSkillResult['failed'][number][] = [];
    for (const agentId of new Set(agentIds)) {
      if (this.agent(agentId)?.archivedAt) {
        continue;
      }
      try {
        await this.editors.addSkill(agentId, skillId);
        succeeded.push(agentId);
      } catch (cause) {
        const error = agentError(cause);
        failed.push({ agentId, name: this.agent(agentId)?.name ?? agentId, error });
      }
    }
    if (succeeded.length) {
      await this.skillList.refresh();
    }
    if (failed.length) {
      const names = failed.map(({ name }) => name).join(agentCoreMessages.t('listSeparator'));
      this.errors.fire({
        skillId,
        error: {
          message: agentCoreMessages.t('addSkillPartialFailure', {
            count: succeeded.length,
            names,
          }),
        },
      });
    }
    return { succeeded, failed };
  }

  private async command(agentId: string, operation: () => Promise<void>): Promise<void> {
    try {
      await operation();
    } catch (cause) {
      this.editors.commandFailed(agentId, cause);
      throw cause;
    }
  }

  private restoreDisplay<K extends List>(list: K): void {
    try {
      const display = this.presentation.readListDisplay(list);
      if (display) {
        runInAction(() => {
          this.listModels[list].display = display;
        });
      }
    } catch (cause) {
      this.errors.fire({ error: agentError(cause) });
    }
  }

  private async resolveAvatar(avatar: AvatarInput): Promise<string> {
    if ('emoji' in avatar) {
      return `emoji:${avatar.emoji}`;
    }
    const { file } = avatar;
    if (!file.type.startsWith('image/')) {
      throw new AgentInputError(agentCoreMessages.t('errorSelectImageFile'));
    }
    const { fileId } = await this.files.upload(file, { name: file.name, mimeType: file.type });
    return fileId;
  }
}
