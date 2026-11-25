import { Disposable } from '@batonai/bedrock/dispose';
import {
  type ConversationListSnapshot,
  type ConversationSummary,
  type FirstSubmissionDraft,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
  type ModelPreferences,
  type Provider,
  type Settings,
} from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { composeSubmission } from '../../common/compose-submission';
import { describeError, isDefinitiveRejection } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';
import { defaultSettings } from '../../common/settings';
import { IComposerService } from '../../composer/composer.interface';
import { NewConversationModel } from './new-conversation-model';
import type { RetentionManager } from './retention-manager';

export class NewConversationManager extends Disposable {
  static readonly deps = [
    IComposerService,
    IAgentConversationDataService,
    IHostFileService,
    IConversationDraftDataService,
    IConversationPresentationDataService,
  ] as const;
  private readonly drafts = new Map<string, NewConversationModel>();
  private readonly firstSubmissions = new Map<string, FirstSubmissionDraft>();
  private readonly sideActivations = new Map<string, FirstSubmissionDraft['creation']>();
  private readonly discardAfterSend = new Set<string>();
  private readonly awaitingProvider = new Set<string>();
  private readonly permissionDefaults = new Map<Provider, Settings['permissionMode']>();
  private modelDefaults: ModelPreferences = { byProvider: {} };

  constructor(
    private readonly retention: RetentionManager,
    private readonly onCreated: (key: string, id: string) => void,
    private readonly composer: IComposerService,
    private readonly data: IAgentConversationDataService,
    private readonly host: IHostFileService,
    private readonly storage: IConversationDraftDataService,
    private readonly preferences: IConversationPresentationDataService,
  ) {
    super();
  }

  create(
    provider: Provider | undefined,
    directory = '',
    key = `new:${crypto.randomUUID()}`,
  ): string {
    if (this.drafts.has(key)) {
      return key;
    }
    const saved = this.readSaved(key);
    const metadata = saved?.newConversation;
    const activating = saved?.sideActivation;
    const useCatalog = metadata?.awaitingProvider ?? !this.modelDefaults.lastProvider;
    const selected =
      saved?.first?.creation.provider ??
      activating?.provider ??
      ((useCatalog && provider) ||
        metadata?.provider ||
        this.modelDefaults.lastProvider ||
        provider ||
        'claude');
    const draft = new NewConversationModel(
      key,
      selected,
      saved?.first?.creation.cwd ?? activating?.cwd ?? (metadata?.cwd || directory),
    );
    this.drafts.set(key, draft);
    if (useCatalog && !provider) {
      this.awaitingProvider.add(key);
    }
    const recent = this.modelDefaults.byProvider[selected] ?? defaultSettings;
    this.composer.init(
      key,
      saved?.first?.creation.settings ??
        activating?.settings ?? {
          ...recent,
          permissionMode: this.permissionDefaults.get(selected) ?? defaultSettings.permissionMode,
        },
    );
    if (saved?.first) {
      this.restoreFirst(draft, saved.first);
    }
    if (activating) {
      this.sideActivations.set(key, activating);
      runInAction(() => {
        draft.uncertain = true;
        draft.sidePending = true;
        draft.error = { message: conversationCoreMessages.t('uncertainSideCreateOnClose') };
      });
    }
    this.saveNew(draft);
    return key;
  }

  private restoreFirst(draft: NewConversationModel, first: FirstSubmissionDraft): void {
    this.firstSubmissions.set(draft.key, first);
    runInAction(() => {
      draft.conversationId = first.conversationId;
      draft.firstText = first.submission.content.text;
      draft.uncertain = !first.conversationId;
      draft.error = { message: conversationCoreMessages.t('uncertainCreateOrSendOnClose') };
    });
  }

  private readSaved(key: string) {
    try {
      return this.storage.read(key);
    } catch {
      return undefined;
    }
  }

  private saveNew(draft: NewConversationModel): void {
    const { key, provider, cwd } = draft;
    try {
      this.storage.saveNewConversation(key, {
        provider,
        cwd,
        awaitingProvider: this.awaitingProvider.has(key),
      });
    } catch (error) {
      runInAction(() => {
        draft.error = describeError(error);
      });
    }
  }

  get(key: string): NewConversationModel | undefined {
    return this.drafts.get(key);
  }

  supplyDefaultDirectory(directory: string): void {
    runInAction(() => {
      for (const draft of this.drafts.values()) {
        if (!draft.cwd && !draft.creating && !draft.uncertain && !draft.conversationId) {
          draft.cwd = directory;
          this.saveNew(draft);
        }
      }
    });
  }

  supplyDefaultProvider(provider: Provider): boolean {
    let changed = false;
    for (const key of this.awaitingProvider) {
      changed = this.setProvider(key, provider) || changed;
    }
    return changed;
  }

  supplyPermissionDefaults(permissions: ConversationListSnapshot['providerPermissions']): void {
    for (const provider of ['claude', 'codex', 'antigravity'] as const) {
      const mode = permissions?.[provider];
      if (!mode || this.permissionDefaults.has(provider)) {
        continue;
      }
      this.permissionDefaults.set(provider, mode);
      for (const draft of this.drafts.values()) {
        if (draft.provider === provider && !this.firstSubmissions.has(draft.key)) {
          this.composer.setSettings(draft.key, { permissionMode: mode });
        }
      }
    }
  }

  rememberPermission(provider: Provider, mode: Settings['permissionMode']): void {
    this.permissionDefaults.set(provider, mode);
  }

  discard(key: string): void {
    this.awaitingProvider.delete(key);
    if (this.drafts.get(key)?.creating) {
      this.discardAfterSend.add(key);
    } else {
      this.drafts.delete(key);
      this.firstSubmissions.delete(key);
      this.sideActivations.delete(key);
      this.composer.discard(key);
    }
  }

  setProvider(key: string, provider: Provider): boolean {
    const draft = this.drafts.get(key);
    if (
      !draft ||
      draft.creating ||
      draft.uncertain ||
      draft.conversationId ||
      this.composer.composer(key).savingPermission
    ) {
      return false;
    }
    this.awaitingProvider.delete(key);
    if (draft.provider === provider) {
      this.saveNew(draft);
      return false;
    }
    this.composer.setSettings(key, {
      ...(this.modelDefaults.byProvider[provider] ?? defaultSettings),
      permissionMode: this.permissionDefaults.get(provider) ?? defaultSettings.permissionMode,
    });
    runInAction(() => {
      draft.provider = provider;
      draft.error = undefined;
    });
    this.saveNew(draft);
    return true;
  }

  restoreModelDefaults(): void {
    this.modelDefaults = this.preferences.readModels();
  }

  remember(provider: Provider, settings: Settings, persist = false): void {
    const { model, reasoningEffort, serviceTier } = settings;
    const next = {
      lastProvider: provider,
      byProvider: {
        ...this.modelDefaults.byProvider,
        [provider]: { model, reasoningEffort, serviceTier },
      },
    };
    if (persist) {
      this.preferences.saveModels(next);
    }
    this.modelDefaults = next;
  }

  async chooseDirectory(key: string): Promise<void> {
    const draft = this.drafts.get(key);
    if (!draft || draft.creating || draft.uncertain || draft.conversationId) {
      return;
    }
    try {
      const cwd = await this.host.chooseDirectory();
      if (cwd !== undefined && this.drafts.get(key) === draft) {
        this.setDirectory(key, cwd);
      }
    } catch (error) {
      runInAction(() => {
        draft.error = describeError(error);
      });
    }
  }

  setDirectory(key: string, cwd: string): void {
    const draft = this.drafts.get(key);
    if (!draft || draft.creating || draft.uncertain || draft.conversationId || draft.cwd === cwd) {
      return;
    }
    runInAction(() => {
      draft.cwd = cwd;
    });
    this.saveNew(draft);
  }

  canSend(key: string): boolean {
    const draft = this.drafts.get(key);
    return Boolean(
      draft &&
        !draft.creating &&
        (this.firstSubmissions.has(key) || (!draft.uncertain && this.composer.canSend(key))),
    );
  }

  async activateForSide(
    key: string,
    createSide: (parent: ConversationSummary, requestId: string) => Promise<void>,
  ): Promise<void> {
    const draft = this.drafts.get(key);
    if (!draft || draft.creating || !draft.cwd || this.firstSubmissions.has(key)) {
      return;
    }
    const activation = this.sideActivations.get(key) ?? {
      provider: draft.provider,
      cwd: draft.cwd,
      settings: this.composer.composer(key).settings,
      clientRequestId: crypto.randomUUID(),
    };
    runInAction(() => {
      draft.creating = true;
      draft.error = undefined;
    });
    let staged = false;
    try {
      this.storage.saveSideActivation(key, activation);
      staged = true;
      this.sideActivations.set(key, activation);
      const parent = await this.data.createConversation(activation);
      await createSide(parent, activation.clientRequestId);
      this.composer.move(key, parent.conversationId);
      this.composer.discard(key);
      this.drafts.delete(key);
      this.sideActivations.delete(key);
      this.awaitingProvider.delete(key);
      this.onCreated(key, parent.conversationId);
    } catch (error) {
      runInAction(() => {
        draft.uncertain = staged;
        draft.sidePending = staged;
        draft.error = describeError(error);
      });
    } finally {
      runInAction(() => {
        draft.creating = false;
      });
      if (this.discardAfterSend.delete(key)) {
        this.discard(key);
      }
    }
  }

  async send(key: string): Promise<void> {
    const draft = this.drafts.get(key);
    if (!draft || !this.canSend(key)) {
      return;
    }
    const retry = Boolean(draft.conversationId);
    let first = this.firstSubmissions.get(key);
    if (!first) {
      first = this.composer.stageFirst(key, {
        provider: draft.provider,
        cwd: draft.cwd,
        settings: this.composer.composer(key).settings,
        clientRequestId: crypto.randomUUID(),
      });
      if (!first) {
        return;
      }
      this.firstSubmissions.set(key, first);
    }
    const { submission, creation } = first;
    runInAction(() => {
      draft.creating = true;
      draft.firstText = submission.content.text;
      draft.error = undefined;
    });
    try {
      let conversationId = draft.conversationId;
      if (!conversationId) {
        const created = await this.data.createConversation(creation);
        if (this.drafts.get(key) !== draft) {
          return;
        }
        conversationId = created.conversationId;
        first = { ...first, conversationId };
        this.storage.saveFirstSubmission(key, first);
        this.firstSubmissions.set(key, first);
        runInAction(() => {
          draft.conversationId = created.conversationId;
        });
      }
      await this.submitNew(draft, conversationId, first, retry);
    } catch (error) {
      if (this.drafts.get(key) !== draft) {
        return;
      }
      const failedBeforeCreation = !draft.conversationId && isDefinitiveRejection(error);
      if (failedBeforeCreation) {
        this.composer.restoreRejectedFirst(key, first);
        this.firstSubmissions.delete(key);
      }
      runInAction(() => {
        draft.uncertain = !draft.conversationId && !isDefinitiveRejection(error);
        if (failedBeforeCreation) {
          draft.firstText = undefined;
        }
        draft.error = describeError(error);
      });
    } finally {
      runInAction(() => {
        draft.creating = false;
      });
      if (this.discardAfterSend.delete(key)) {
        this.discard(key);
      }
    }
  }

  private async submitNew(
    draft: NewConversationModel,
    conversationId: string,
    first: FirstSubmissionDraft,
    retry: boolean,
  ): Promise<void> {
    const hold = this.retention.open(conversationId);
    try {
      const manager = this.retention.get(conversationId);
      const ready = await manager?.ready(retry);
      if (this.drafts.get(draft.key) !== draft) {
        return;
      }
      if (!manager || !ready || this.retention.get(conversationId) !== manager) {
        throw new Error(conversationCoreMessages.t('syncCreatedConversationFailed'));
      }
      const item = composeSubmission(first.submission);
      const requestId = first.creation.clientRequestId;
      this.storage.stage(conversationId, { requestId, item, submitOnly: true }, false);
      if (this.composer.canSend(draft.key)) {
        const { content, quote } = this.composer.take(draft.key);
        this.composer.restore(conversationId, content, quote);
      }
      this.composer.discard(draft.key);
      this.firstSubmissions.delete(draft.key);
      this.drafts.delete(draft.key);
      this.awaitingProvider.delete(draft.key);
      this.remember(first.creation.provider, first.creation.settings);
      this.onCreated(draft.key, conversationId);
      await manager.commands.send(item, true, requestId, true);
    } finally {
      hold.dispose();
    }
  }

  override dispose(): void {
    for (const key of this.drafts.keys()) {
      this.composer.release(key);
    }
    this.drafts.clear();
    this.firstSubmissions.clear();
    this.sideActivations.clear();
    this.discardAfterSend.clear();
    super.dispose();
  }
}
