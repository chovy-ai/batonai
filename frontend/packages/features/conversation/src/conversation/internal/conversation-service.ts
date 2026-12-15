import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Answer,
  type Attachment,
  type ConversationSummary,
  type FileEdit,
  type FolderProject,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
  IProviderDataService,
  ISkillDataService,
  type PermissionMode,
  type Provider,
  type ProviderRuntime,
  type Settings,
  type SubmitInput,
  type WorkspaceDirectory,
  type WorkspacePreview,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import { type ComposerTarget, IComposerService } from '../../composer';
import { IConversationListService } from '../../conversation-list';
import { ISessionService } from '../../session';
import type {
  ConversationLineage,
  ConversationLineageLink,
  IConversationModel,
  IConversationService,
} from '../contract/conversation.interface';
import { ArtifactsManager } from './artifacts-manager';
import { ConversationModel, DEFAULT_SETTINGS } from './conversation-model';
import { createConversationSessionSource } from './conversation-session-source';
import { DelegationManager } from './delegation-manager';

/** A new conversation's composer: its draft lives in draft storage until the first send creates it. */
function createDraftComposerTarget(
  draftKey: string,
  draftData: IConversationDraftDataService,
  create: (input: SubmitInput) => Promise<unknown>,
): ComposerTarget {
  return {
    async send(submission) {
      await create(submission.input);
    },
    readDraft() {
      const editor = draftData.read(draftKey).editor;
      if (!editor) {
        return undefined;
      }
      return {
        text: editor.text,
        attachments: editor.attachments,
        pastedResourceIds: editor.pastedResourceIds ?? [],
        quote: editor.quote,
        references: editor.references,
      };
    },
    saveDraft(draft) {
      draftData.saveEditor(draftKey, {
        text: draft.text,
        attachments: draft.attachments,
        pastedResourceIds: draft.pastedResourceIds,
        quote: draft.quote,
        references: draft.references,
        dirty: {},
      });
    },
    clearDraft() {
      draftData.remove(draftKey);
    },
  };
}

export class ConversationService extends Disposable implements IConversationService {
  static readonly deps = [
    IInstantiationService,
    IAgentConversationDataService,
    IProviderDataService,
    IConversationDraftDataService,
    IConversationPresentationDataService,
    ISkillDataService,
    IConversationListService,
    ISessionService,
    IComposerService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new ConversationModel();
  readonly model: IConversationModel = this.state;
  readonly list: IConversationListService;
  readonly sessions: ISessionService;
  readonly composers: IComposerService;
  private readonly delegation: DelegationManager;
  private readonly artifacts: ArtifactsManager;
  private readonly embeddedKeys = new Set<string>();
  private started = false;

  constructor(
    instantiation: IInstantiationService,
    private readonly conversationData: IAgentConversationDataService,
    private readonly providerData: IProviderDataService,
    private readonly draftData: IConversationDraftDataService,
    private readonly presentation: IConversationPresentationDataService,
    private readonly skillData: ISkillDataService,
    list: IConversationListService,
    private readonly sessionBase: ISessionService,
    composers: IComposerService,
  ) {
    super();
    this.list = list;
    this.sessions = sessionBase;
    this.composers = composers;
    this.delegation = this._register(instantiation.createInstance(DelegationManager, this.state));
    this.artifacts = this._register(instantiation.createInstance(ArtifactsManager, this.state));
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.syncPresentationPreferences();
    this.delegation.start();
  }

  async loadProviders(): Promise<void> {
    const providers = await this.providerData.listProviders();
    const prefs = this.readModelsSafely();
    const preferredProvider = this.resolvePreferredProvider(prefs, providers);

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
    this.closePage();
    this.artifacts.clearSubscription();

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
      this.artifacts.subscribeResources(conversationId);
      void this.artifacts.refreshResources();
      void this.delegation.refreshSubtasks();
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
    if (this.state.mode !== 'draft' || this.state.draftId !== draftId) {
      this.closePage();
    }

    const prefs = this.readModelsSafely();
    const provider = this.resolvePreferredProvider(prefs, this.state.providers);
    const savedModel = prefs.byProvider[provider];

    const draftKey = `draft:${draftId}`;
    this.composers.open(
      draftKey,
      createDraftComposerTarget(draftKey, this.draftData, (input) => this.submitDraft(input)),
    );

    runInAction(() => {
      this.state.mode = 'draft';
      this.state.draftId = draftId;
      this.state.conversationId = undefined;
      this.state.summary = undefined;
      this.state.provider = provider;
      this.state.cwd = project?.path ?? (this.state.cwd || '/home/node/batonai/workspaces');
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

    if (this.state.providers.length === 0) {
      void this.loadProviders();
    } else {
      void this.loadModelsForProvider(provider);
    }
  }

  async submitDraft(input: {
    text: string;
    attachments?: readonly Attachment[];
  }): Promise<ConversationSummary | undefined> {
    const trimmed = input.text.trim();
    const attachments = [...(input.attachments ?? [])];
    if (!trimmed && attachments.length === 0) {
      return undefined;
    }

    const created = await this.conversationData.createConversation({
      provider: this.state.provider,
      cwd: this.state.cwd,
      settings: this.state.settings,
      input: {
        text: input.text,
        attachments,
      },
      clientRequestId: crypto.randomUUID(),
    });

    if (this.state.draftId) {
      const submittedDraftId = this.state.draftId;
      this.draftData.remove(`draft:${submittedDraftId}`);
      this.list.removeDraft(submittedDraftId);
    }
    await this.openConversation(created.conversationId);
    this.list.setActiveSelection({ conversationId: created.conversationId });
    return created;
  }

  async setProvider(provider: Provider): Promise<void> {
    const prefs = this.readModelsSafely();
    const saved = prefs.byProvider[provider];
    runInAction(() => {
      this.state.provider = provider;
      this.state.settings = {
        ...this.state.settings,
        model: saved?.model ?? '',
        reasoningEffort: saved?.reasoningEffort ?? '',
        speed: saved?.speed ?? '',
      };
    });
    this.saveModelPreference(provider, this.state.settings);
    await this.loadModelsForProvider(provider);
  }

  async setModel(modelId: string): Promise<void> {
    const found = this.state.models.find((item) => item.id === modelId);
    await this.applySettingsPatch({
      model: modelId,
      reasoningEffort: found?.defaultReasoningEffort ?? this.state.settings.reasoningEffort,
    });
  }

  async setReasoningEffort(effort: string): Promise<void> {
    await this.applySettingsPatch({ reasoningEffort: effort });
  }

  async setSpeed(tier: string): Promise<void> {
    await this.applySettingsPatch({ speed: tier });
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

  refreshResources(): Promise<void> {
    return this.artifacts.refreshResources();
  }

  loadMoreResources(): Promise<void> {
    return this.artifacts.loadMoreResources();
  }

  refreshSubtasks(): Promise<void> {
    return this.delegation.refreshSubtasks();
  }

  getSubtaskStatus(targetId?: string): 'waiting' | 'running' | 'idle' {
    return this.delegation.getSubtaskStatus(targetId);
  }

  deriveLineage(
    conversationId?: string,
    untitledFallback = 'New conversation',
  ): ConversationLineage {
    if (!conversationId) {
      return { relatedConversations: [] };
    }
    const conversations = this.list.model.conversations;
    const current = conversations.find((item) => item.conversationId === conversationId);
    const parentId =
      current?.fork?.sourceConversationId ??
      current?.side?.sourceConversationId ??
      current?.parentSessionId;
    const parent = parentId
      ? conversations.find((item) => item.conversationId === parentId)
      : undefined;
    const parentConversation = parent
      ? { id: parent.conversationId, title: parent.title.trim() || untitledFallback }
      : undefined;
    const relatedConversations: ConversationLineageLink[] = [];
    if (parentConversation) {
      relatedConversations.push({ ...parentConversation, relation: 'parent' });
    }
    for (const item of conversations) {
      if (item.conversationId === conversationId) {
        continue;
      }
      if (item.fork?.sourceConversationId === conversationId) {
        relatedConversations.push({
          id: item.conversationId,
          title: item.title.trim() || untitledFallback,
          relation: 'fork',
        });
      } else if (item.side?.sourceConversationId === conversationId) {
        relatedConversations.push({
          id: item.conversationId,
          title: item.title.trim() || untitledFallback,
          relation: 'side',
        });
      }
    }
    return { parentConversation, relatedConversations };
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

  answerSubtaskApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'root_session' = 'once',
  ): Promise<void> {
    return this.delegation.answerSubtaskApproval(taskId, interactionId, status, scope);
  }

  answerSubtaskQuestion(taskId: string, interactionId: string, answer: Answer): Promise<void> {
    return this.delegation.answerSubtaskQuestion(taskId, interactionId, answer);
  }

  listWorkspaceDirectory(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspaceDirectory> {
    return this.artifacts.listWorkspaceDirectory(path, signal, grantId);
  }

  readWorkspaceFile(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspacePreview> {
    return this.artifacts.readWorkspaceFile(path, signal, grantId);
  }

  readChange(seq: number, index: number, signal?: AbortSignal): Promise<FileEdit> {
    return this.artifacts.readChange(seq, index, signal);
  }

  loadChangeDiff(itemId: string, changeIndex: number): Promise<void> {
    return this.artifacts.loadChangeDiff(itemId, changeIndex);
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
    this.composers.addReference(mainKey, {
      kind: 'session',
      id: targetId,
      label: title || targetId,
    });
  }

  /** Closes the page's session, or its composer when the page is a new-conversation draft. */
  private closePage(): void {
    const key = this.state.sessionKey;
    if (!key) {
      return;
    }
    if (this.state.mode === 'draft') {
      this.composers.destroy(key);
    } else {
      this.sessionBase.destroy(key);
    }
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

  private readModelsSafely(): ReturnType<IConversationPresentationDataService['readModels']> {
    try {
      return this.presentation.readModels();
    } catch {
      return { byProvider: {} };
    }
  }

  private resolvePreferredProvider(
    prefs: ReturnType<IConversationPresentationDataService['readModels']>,
    providers: readonly ProviderRuntime[],
  ): Provider {
    if (providers.length === 0) {
      return prefs.lastProvider ?? this.state.provider;
    }
    if (
      prefs.lastProvider &&
      providers.some((p) => p.provider === prefs.lastProvider && p.available)
    ) {
      return prefs.lastProvider;
    }
    if (providers.some((p) => p.provider === this.state.provider && p.available)) {
      return this.state.provider;
    }
    return providers.find((p) => p.available)?.provider ?? providers[0]?.provider ?? 'claude';
  }

  private saveModelPreference(provider: Provider, settings: Settings): void {
    try {
      const current = this.readModelsSafely();
      this.presentation.saveModels({
        lastProvider: provider,
        byProvider: {
          ...current.byProvider,
          [provider]: {
            model: settings.model,
            reasoningEffort: settings.reasoningEffort,
            speed: settings.speed,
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
        const currentKnown = models.some((item) => item.id === this.state.settings.model);
        const shouldResetModel =
          models.length > 0 &&
          (!this.state.settings.model || (this.state.mode !== 'conversation' && !currentKnown));
        if (shouldResetModel) {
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
