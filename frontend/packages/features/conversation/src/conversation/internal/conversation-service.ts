import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Answer,
  type ConversationSummary,
  type FileEdit,
  type FileRef,
  type FolderProject,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
  IDelegationDataService,
  IProviderDataService,
  ISkillDataService,
  type PathRef,
  type PermissionMode,
  type Provider,
  type Settings,
  type WorkspaceDirectory,
  type WorkspacePreview,
} from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import { ISessionBaseService, type SessionSource } from '@batonai/session-base';
import { runInAction } from 'mobx';
import type { IConversationModel, IConversationService } from '../contract/conversation.interface';
import { ConversationModel, DEFAULT_SETTINGS } from './conversation-model';
import { createConversationSessionSource } from './conversation-session-source';

function createDraftSessionSource(
  draftId: string,
  cwd: string,
  draftData: IConversationDraftDataService,
): SessionSource {
  return {
    loadSnapshot: async () => ({
      turns: [],
      hasOlderTurns: false,
      queue: { revision: 0, paused: false, submissionIds: [] },
      submissions: [],
      lastSeq: 0,
      cwd,
    }),
    loadOlderTurns: async () => ({ turns: [], hasOlderTurns: false }),
    subscribe: () => ({ dispose: () => undefined, ready: Promise.resolve(true) }),
    submit: async () => {
      throw new Error('Draft sessions must be submitted via IConversationService.submitDraft.');
    },
    steer: async () => {
      throw new Error('Cannot steer a draft session.');
    },
    interruptTurn: async () => undefined,
    answerInteraction: async () => undefined,
    updateQueue: async () => ({ revision: 0, paused: false, submissionIds: [] }),
    readDraft() {
      const editor = draftData.read(`draft:${draftId}`).editor;
      if (!editor) {
        return undefined;
      }
      return {
        text: editor.text,
        files: editor.files,
        paths: editor.paths,
        pastedFileIds: editor.pastedFileIds ?? [],
        quote: editor.quote,
        references: editor.references,
      };
    },
    saveDraft(draft) {
      draftData.saveEditor(`draft:${draftId}`, {
        text: draft.text,
        files: draft.files,
        paths: draft.paths,
        pastedFileIds: draft.pastedFileIds,
        quote: draft.quote,
        references: draft.references,
        dirty: {},
      });
    },
    clearDraft() {
      draftData.remove(`draft:${draftId}`);
    },
  };
}

export class ConversationService extends Disposable implements IConversationService {
  static readonly deps = [
    IAgentConversationDataService,
    IProviderDataService,
    IConversationDraftDataService,
    IConversationPresentationDataService,
    IDelegationDataService,
    ISkillDataService,
    ISessionBaseService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new ConversationModel();
  readonly model: IConversationModel = this.state;
  private resourceSubscription?: IDaemonSubscription;
  private readonly embeddedKeys = new Set<string>();

  constructor(
    private readonly conversationData: IAgentConversationDataService,
    private readonly providerData: IProviderDataService,
    private readonly draftData: IConversationDraftDataService,
    private readonly presentation: IConversationPresentationDataService,
    private readonly delegationData: IDelegationDataService,
    private readonly skillData: ISkillDataService,
    private readonly sessionBase: ISessionBaseService,
  ) {
    super();
    this.syncPresentationPreferences();
    this._register(
      this.delegationData.subscribe((push) => {
        if (push.type === 'delegation_task.updated' && this.state.conversationId) {
          const belongsToConversation =
            push.task.parent.id === this.state.conversationId ||
            push.task.rootSessionId === this.state.conversationId;
          if (belongsToConversation) {
            runInAction(() => {
              const idx = this.state.subtasks.findIndex((item) => item.taskId === push.task.taskId);
              if (idx >= 0) {
                this.state.subtasks[idx] = push.task;
              } else {
                this.state.subtasks.push(push.task);
              }
            });
          }
        }
      }),
    );
  }

  async loadProviders(): Promise<void> {
    const providers = await this.providerData.listProviders();
    const prefs = this.presentation.readModels();
    const preferredProvider =
      prefs.lastProvider && providers.some((p) => p.provider === prefs.lastProvider && p.available)
        ? prefs.lastProvider
        : (providers.find((p) => p.available)?.provider ?? providers[0]?.provider ?? 'claude');

    runInAction(() => {
      this.state.providers = [...providers];
      if (this.state.mode !== 'conversation') {
        this.state.provider = preferredProvider;
      }
    });
    await this.loadModelsForProvider(this.state.provider);
  }

  async openConversation(conversationId: string): Promise<void> {
    if (this.state.mode === 'conversation' && this.state.conversationId === conversationId) {
      return;
    }
    const previousKey = this.state.sessionKey;
    if (previousKey) {
      this.sessionBase.destroy(previousKey);
    }
    this.resourceSubscription?.dispose();
    this.resourceSubscription = undefined;

    runInAction(() => {
      this.state.mode = 'conversation';
      this.state.conversationId = conversationId;
      this.state.draftId = undefined;
      this.state.usage = undefined;
      this.state.resources = [];
      this.state.resourcesNextBefore = undefined;
      this.state.subtasks = [];
      this.state.loading = true;
      this.state.error = undefined;
    });
    this.syncPresentationPreferences();

    const source = createConversationSessionSource({
      conversationId,
      provider: () => this.state.provider,
      settings: () => this.state.settings,
      conversationData: this.conversationData,
      draftData: this.draftData,
      skillData: this.skillData,
      onCompact: () => this.compact(),
      onSnapshotLoaded: ({ summary, settings }) => {
        runInAction(() => {
          this.state.summary = summary;
          this.state.provider = summary.provider;
          this.state.cwd = summary.cwd;
          this.state.settings = { ...settings };
        });
        void this.loadModelsForProvider(summary.provider);
      },
    });

    try {
      await this.sessionBase.open(`conversation:${conversationId}`, source);
      this.resourceSubscription = this.conversationData.subscribeConversation(
        conversationId,
        (push) => {
          if (
            push.type === 'conversation.events' &&
            push.events?.some((event) => event.type === 'conversation.resources_changed')
          ) {
            void this.refreshResources();
          }
        },
      );
      void this.refreshResources();
      void this.refreshSubtasks();
      void this.refreshUsage(false);
    } catch (error) {
      runInAction(() => {
        this.state.error = error instanceof Error ? error.message : String(error);
      });
    } finally {
      runInAction(() => {
        this.state.loading = false;
      });
    }
  }

  async openDraft(draftId: string, project?: Pick<FolderProject, 'path'>): Promise<void> {
    const previousKey = this.state.sessionKey;
    if (previousKey && previousKey !== `draft:${draftId}`) {
      this.sessionBase.destroy(previousKey);
    }

    const prefs = this.presentation.readModels();
    const provider = prefs.lastProvider ?? this.state.provider;
    const savedModel = prefs.byProvider[provider];

    runInAction(() => {
      this.state.mode = 'draft';
      this.state.draftId = draftId;
      this.state.conversationId = undefined;
      this.state.summary = undefined;
      this.state.provider = provider;
      this.state.cwd = project?.path ?? this.state.cwd;
      this.state.settings = {
        ...DEFAULT_SETTINGS,
        ...(savedModel ?? {}),
      };
      this.state.usage = undefined;
      this.state.resources = [];
      this.state.resourcesNextBefore = undefined;
      this.state.subtasks = [];
      this.state.error = undefined;
    });
    this.syncPresentationPreferences();

    await this.sessionBase.open(
      `draft:${draftId}`,
      createDraftSessionSource(draftId, this.state.cwd, this.draftData),
    );
    if (this.state.providers.length === 0) {
      void this.loadProviders();
    } else {
      void this.loadModelsForProvider(provider);
    }
  }

  async submitDraft(input: {
    text: string;
    files?: readonly FileRef[];
    paths?: readonly PathRef[];
  }): Promise<ConversationSummary | undefined> {
    const trimmed = input.text.trim();
    const files = [...(input.files ?? [])];
    const paths = [...(input.paths ?? [])];
    if (!trimmed && files.length === 0 && paths.length === 0) {
      return undefined;
    }

    const created = await this.conversationData.createConversation({
      provider: this.state.provider,
      cwd: this.state.cwd,
      settings: this.state.settings,
      item: {
        text: input.text,
        files,
        paths,
      },
      clientRequestId: crypto.randomUUID(),
    });

    if (this.state.draftId) {
      this.draftData.remove(`draft:${this.state.draftId}`);
    }
    await this.openConversation(created.conversationId);
    return created;
  }

  async setProvider(provider: Provider): Promise<void> {
    const prefs = this.presentation.readModels();
    const saved = prefs.byProvider[provider];
    runInAction(() => {
      this.state.provider = provider;
      this.state.settings = {
        ...this.state.settings,
        model: saved?.model ?? '',
        reasoningEffort: saved?.reasoningEffort ?? '',
        serviceTier: saved?.serviceTier ?? '',
      };
    });
    this.saveModelPreference(provider, this.state.settings);
    await this.loadModelsForProvider(provider);
  }

  async setModel(modelId: string): Promise<void> {
    const found = this.state.models.find((item) => item.id === modelId);
    const patch: Partial<Settings> = {
      model: modelId,
      reasoningEffort: found?.defaultReasoningEffort ?? this.state.settings.reasoningEffort,
    };
    await this.applySettingsPatch(patch);
  }

  async setReasoningEffort(effort: string): Promise<void> {
    await this.applySettingsPatch({ reasoningEffort: effort });
  }

  async setServiceTier(tier: string): Promise<void> {
    await this.applySettingsPatch({ serviceTier: tier });
  }

  async setPermissionMode(mode: PermissionMode): Promise<void> {
    runInAction(() => {
      this.state.settings = { ...this.state.settings, permissionMode: mode };
    });
    await this.conversationData.saveProviderPermission(
      this.state.provider,
      mode,
      this.state.conversationId,
    );
  }

  async setDirectory(cwd: string): Promise<void> {
    runInAction(() => {
      this.state.cwd = cwd;
    });
    if (this.state.conversationId) {
      await this.conversationData.setDirectory(this.state.conversationId, cwd);
    }
  }

  async rename(title: string): Promise<void> {
    const trimmed = title.trim();
    if (!trimmed || !this.state.conversationId) {
      return;
    }
    runInAction(() => {
      if (this.state.summary) {
        this.state.summary = { ...this.state.summary, title: trimmed };
      }
    });
    await this.conversationData.updateConversation(this.state.conversationId, { title: trimmed });
  }

  async fork(turnId?: string): Promise<ConversationSummary | undefined> {
    if (!this.state.conversationId) {
      return undefined;
    }
    return this.conversationData.forkConversation({
      sourceConversationId: this.state.conversationId,
      sourceTurnId: turnId,
      clientRequestId: crypto.randomUUID(),
    });
  }

  async compact(): Promise<void> {
    if (!this.state.conversationId) {
      return;
    }
    await this.conversationData.compactConversation(this.state.conversationId, crypto.randomUUID());
  }

  async refreshUsage(force = false): Promise<void> {
    if (!this.state.conversationId) {
      return;
    }
    try {
      const usage = await this.conversationData.readUsage(
        this.state.provider,
        this.state.conversationId,
        force,
      );
      runInAction(() => {
        this.state.usage = usage;
      });
    } catch {
      // Usage is optional per provider.
    }
  }

  async refreshResources(): Promise<void> {
    if (!this.state.conversationId) {
      return;
    }
    try {
      const page = await this.conversationData.listResources(this.state.conversationId);
      runInAction(() => {
        this.state.resources = [...page.entries];
        this.state.resourcesNextBefore = page.nextBefore;
      });
    } catch {
      // Ignore transient resource load errors.
    }
  }

  async loadMoreResources(): Promise<void> {
    const id = this.state.conversationId;
    const before = this.state.resourcesNextBefore;
    if (!id || before === undefined) {
      return;
    }
    try {
      const page = await this.conversationData.listResources(id, before);
      runInAction(() => {
        this.state.resources = [...this.state.resources, ...page.entries];
        this.state.resourcesNextBefore = page.nextBefore;
      });
    } catch {
      // Ignore transient resource load errors.
    }
  }

  async refreshSubtasks(): Promise<void> {
    const sessionKey = this.state.sessionKey;
    if (!sessionKey) {
      return;
    }
    const sessionModel = this.sessionBase.session(sessionKey);
    const ids = new Set<string>();
    for (const entry of sessionModel?.timelineEntries ?? []) {
      if (entry.kind === 'delegation' && entry.item.sessionId) {
        ids.add(entry.item.sessionId);
      } else if (entry.kind === 'delegation_group') {
        for (const item of entry.items) {
          if (item.sessionId) {
            ids.add(item.sessionId);
          }
        }
      }
    }
    if (ids.size === 0) {
      return;
    }
    try {
      const tasks = await this.delegationData.getTasks([...ids]);
      runInAction(() => {
        this.state.subtasks = [...tasks];
      });
    } catch {
      // Ignore transient delegation load errors.
    }
  }

  async stopBackgroundTasks(): Promise<void> {
    if (!this.state.conversationId) {
      return;
    }
    await this.conversationData.stopBackgroundTasks(this.state.conversationId);
  }

  toggleFavoriteModel(provider: Provider, modelId: string): void {
    const exists = this.state.favoriteModels.some(
      (item) => item.provider === provider && item.modelId === modelId,
    );
    const next = exists
      ? this.state.favoriteModels.filter(
          (item) => !(item.provider === provider && item.modelId === modelId),
        )
      : [...this.state.favoriteModels, { provider, modelId }];
    runInAction(() => {
      this.state.favoriteModels = next;
    });
    try {
      this.presentation.saveFavoriteModels?.(next);
    } catch {
      // Ignore storage persistence errors.
    }
  }

  async answerSubtaskApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'root_session' = 'once',
  ): Promise<void> {
    await this.delegationData.answerApproval(taskId, interactionId, status, scope);
  }

  async answerSubtaskQuestion(
    taskId: string,
    interactionId: string,
    answer: Answer,
  ): Promise<void> {
    await this.delegationData.answerQuestion(taskId, interactionId, answer);
  }

  async listWorkspaceDirectory(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspaceDirectory> {
    if (!this.state.conversationId) {
      return { path, entries: [], truncated: false };
    }
    return this.conversationData.listWorkspaceDirectory(
      this.state.conversationId,
      path,
      signal,
      grantId,
    );
  }

  async readWorkspaceFile(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspacePreview> {
    if (!this.state.conversationId) {
      throw new Error('No active conversation.');
    }
    return this.conversationData.readWorkspaceFile(
      this.state.conversationId,
      path,
      signal,
      grantId,
    );
  }

  async readChange(seq: number, index: number, signal?: AbortSignal): Promise<FileEdit> {
    if (!this.state.conversationId) {
      throw new Error('No active conversation.');
    }
    return this.conversationData.readChange(this.state.conversationId, seq, index, signal);
  }

  async loadChangeDiff(itemId: string, changeIndex: number): Promise<void> {
    const key = this.state.sessionKey;
    if (!key || !this.state.conversationId) {
      return;
    }
    const seq = this.sessionBase.findItemEventSeq(key, itemId);
    if (seq === undefined) {
      return;
    }
    try {
      const edit = await this.readChange(seq, changeIndex);
      if (edit.diff !== undefined) {
        this.sessionBase.cacheChangeDiff(key, itemId, changeIndex, edit.diff);
      }
    } catch {
      // Ignore transient diff load errors.
    }
  }

  async createSideChat(quote?: string): Promise<ConversationSummary | undefined> {
    if (!this.state.conversationId) {
      return undefined;
    }
    return this.conversationData.createSideConversation({
      sourceConversationId: this.state.conversationId,
      quote,
      clientRequestId: crypto.randomUUID(),
    });
  }

  async deleteSideConversation(conversationId: string): Promise<void> {
    this.closeEmbeddedSession(conversationId);
    await this.conversationData.deleteConversation(conversationId);
  }

  async openEmbeddedSession(targetId: string): Promise<string> {
    const key = `embedded:${targetId}`;
    if (this.sessionBase.session(key)) {
      this.embeddedKeys.add(key);
      return key;
    }
    const source = createConversationSessionSource({
      conversationId: targetId,
      provider: () => this.state.provider,
      settings: () => this.state.settings,
      conversationData: this.conversationData,
      draftData: this.draftData,
      skillData: this.skillData,
      onCompact: async () => {
        await this.conversationData.compactConversation(targetId, crypto.randomUUID());
      },
      onSnapshotLoaded: () => undefined,
    });
    this.embeddedKeys.add(key);
    await this.sessionBase.open(key, source);
    return key;
  }

  closeEmbeddedSession(targetId: string): void {
    const key = `embedded:${targetId}`;
    if (this.embeddedKeys.delete(key) || this.sessionBase.session(key)) {
      this.sessionBase.destroy(key);
    }
  }

  addSideChatToMainDraft(targetId: string, title: string): void {
    const mainKey = this.state.sessionKey;
    if (!mainKey) {
      return;
    }
    this.sessionBase.addReference(mainKey, {
      kind: 'session',
      id: targetId,
      label: title || targetId,
    });
  }

  private syncPresentationPreferences(): void {
    try {
      const composerPreferences = this.presentation.readComposerPreferences?.();
      const favoriteModels = this.presentation.readFavoriteModels?.();
      runInAction(() => {
        if (composerPreferences) {
          this.state.composerPreferences = composerPreferences;
        }
        if (favoriteModels) {
          this.state.favoriteModels = [...favoriteModels];
        }
      });
    } catch {
      // Ignore storage read errors.
    }
  }

  override dispose(): void {
    this.resourceSubscription?.dispose();
    this.resourceSubscription = undefined;
    for (const key of this.embeddedKeys) {
      this.sessionBase.destroy(key);
    }
    this.embeddedKeys.clear();
    super.dispose();
  }

  private async applySettingsPatch(patch: Partial<Settings>): Promise<void> {
    const next: Settings = { ...this.state.settings, ...patch };
    runInAction(() => {
      this.state.settings = next;
    });
    this.saveModelPreference(this.state.provider, next);
    if (this.state.conversationId) {
      await this.conversationData.updateSettings(this.state.conversationId, patch);
    }
  }

  private saveModelPreference(provider: Provider, settings: Settings): void {
    try {
      const current = this.presentation.readModels();
      this.presentation.saveModels({
        lastProvider: provider,
        byProvider: {
          ...current.byProvider,
          [provider]: {
            model: settings.model,
            reasoningEffort: settings.reasoningEffort,
            serviceTier: settings.serviceTier,
          },
        },
      });
    } catch {
      // Ignore storage persistence errors.
    }
  }

  private async loadModelsForProvider(provider: Provider): Promise<void> {
    try {
      const models = await this.providerData.listModels(provider);
      runInAction(() => {
        this.state.models = [...models];
        if (!this.state.settings.model && models.length > 0) {
          const fallback = models.find((item) => item.isDefault) ?? models[0];
          if (fallback) {
            this.state.settings = {
              ...this.state.settings,
              model: fallback.id,
              reasoningEffort:
                this.state.settings.reasoningEffort || fallback.defaultReasoningEffort,
            };
          }
        }
      });
    } catch {
      // Keep previous model list if provider fails.
    }
  }
}
