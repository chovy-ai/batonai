import { IInstantiationService } from '@batonai/bedrock/di';
import {
  Disposable,
  EmptyDispose,
  type IDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  type CompletionPosition,
  type ConversationReference,
  type ConversationSummary,
  type CreateSideConversationInput,
  IAgentConversationDataService,
  IConversationDraftDataService,
  ISessionDraftDataService,
  type Provider,
  type Settings,
  type SideTab,
} from '@batonai/data-service';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { IHostFileService, StatusCode } from '@batonai/infra';
import {
  IHostWebPreviewService,
  type WebPreviewCommand,
  webPreviewAddress,
} from '@batonai/infra/host-web-preview';
import { ISessionBaseService } from '@batonai/session-base';
import { observable, runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';
import { workspaceLink } from '../../common/workspace-link';
import { workspaceLinkHints, workspaceLookupMessage } from '../../common/workspace-link-hints';
import { IComposerService } from '../../composer/composer.interface';
import type {
  ConversationError,
  ConversationSection,
  ConversationUsageState,
  IAgentConversationService,
  IConversationListModel,
  IConversationModel,
  INewConversationModel,
  IProviderCatalogModel,
} from '../agent-conversation.interface';
import { ConversationImportManager } from './conversation-import-manager';
import { conversationSessionSource } from './conversation-session-source';
import { ConversationSideLayoutManager } from './conversation-side-layout-manager';
import { ListManager } from './list-manager';
import { NewConversationManager } from './new-conversation-manager';
import { ProviderCatalogManager } from './provider-catalog-manager';
import { RetentionManager } from './retention-manager';

export class AgentConversationService extends Disposable implements IAgentConversationService {
  static readonly deps = [
    IInstantiationService,
    IComposerService,
    IAgentConversationDataService,
    IHostFileService,
    IHostWebPreviewService,
    ISessionBaseService,
    IDelegationBaseService,
    IConversationDraftDataService,
    ISessionDraftDataService,
  ] as const;
  declare readonly _serviceBrand: undefined;

  private readonly catalog: ProviderCatalogManager;
  private readonly history: ConversationImportManager;
  private readonly listing: ListManager;
  private readonly retention: RetentionManager;
  private readonly drafts: NewConversationManager;
  private readonly side: ConversationSideLayoutManager;
  private readonly landingDrafts = observable.map<object, string>();
  private readonly forkRequests = new Map<string, string>();
  private readonly usageByScope = observable.map<string, ConversationUsageState>(
    {},
    { deep: false },
  );
  private readonly didCreate = this._register(new Emitter<[string, string]>());
  private readonly didDelete = this._register(new Emitter<[string]>());
  readonly onDidCreateConversation = this.didCreate.event;
  readonly onDidDeleteConversation = this.didDelete.event;
  readonly list: IConversationListModel;
  readonly providers: IProviderCatalogModel;
  readonly nativeHistory: IAgentConversationService['nativeHistory'];

  constructor(
    instantiation: IInstantiationService,
    private readonly input: IComposerService,
    private readonly data: IAgentConversationDataService,
    private readonly host: IHostFileService,
    private readonly webPreview: IHostWebPreviewService,
    private readonly sessions: ISessionBaseService,
    private readonly delegations: IDelegationBaseService,
    private readonly draftData: IConversationDraftDataService,
    sessionDrafts: ISessionDraftDataService,
  ) {
    super();
    this._register(
      delegations.registerOwner('agentconversation', {
        source: (owner) => conversationSessionSource(owner.id, data, draftData),
        drafts: sessionDrafts,
      }),
    );
    this.retention = this._register(
      instantiation.createInstance(
        RetentionManager,
        (provider) => this.loadModels(provider),
        (id) => ({
          openResource: (href, kind) => {
            if (kind === 'path') {
              this.previewWorkspaceFile(id, href);
              return Promise.resolve(undefined);
            }
            return this.openTranscriptResource(id, href);
          },
          openAttachment: (fileId, name) => this.openAttachment(id, fileId, name),
          completionShown: (position) => this.markCompletionRead(id, position),
          editQueued: (submissionId, revision) => this.editQueued(id, submissionId, revision),
        }),
      ),
    );
    this.drafts = this._register(
      instantiation.createInstance(NewConversationManager, this.retention, (key, id) =>
        this.didCreate.fire(key, id),
      ),
    );
    this.catalog = this._register(instantiation.createInstance(ProviderCatalogManager));
    this.side = this._register(
      instantiation.createInstance(ConversationSideLayoutManager, (id) =>
        this.list.deleted.has(id) ? EmptyDispose : this.retention.open(id),
      ),
    );
    this.history = this._register(instantiation.createInstance(ConversationImportManager));
    this.nativeHistory = this.history.model;
    this.listing = this._register(
      instantiation.createInstance(
        ListManager,
        (id) => {
          this.retention.remove(id);
          this.input.discard(id);
          this.side.remove(id);
          this.didDelete.fire(id);
        },
        ({ projects, providerPermissions }) => {
          const directory = projects.find(({ isDefault }) => isDefault)?.path;
          if (directory) {
            this.drafts.supplyDefaultDirectory(directory);
          }
          this.drafts.supplyPermissionDefaults(providerPermissions);
        },
      ),
    );
    this.list = this.listing.model;
    this.providers = this.catalog.model;
  }

  delegationSummary(id: string) {
    return this.delegations.summary({ kind: 'agentconversation', id });
  }
  get delegationTargets() {
    return this.delegations.targets;
  }
  selectDelegationTarget(id: string, targetId: string, text: string): void {
    const target = this.delegations.targets.find((t) => `${t.kind}:${t.id}` === targetId);
    if (target) {
      this.delegations.addMention(`conversation:${id}`, target);
    }
    this.setText(id, text);
  }
  startListSync(): void {
    this.listing.start();
  }

  restoreModelPreferences(): void {
    try {
      this.drafts.restoreModelDefaults();
    } catch (error) {
      runInAction(() => {
        this.listing.model.error = describeError(error);
      });
    }
  }

  loadNativeHistory(older = false): void {
    void this.history.load(older);
  }

  selectHistoryProvider(provider: Provider): void {
    this.history.selectProvider(provider);
  }

  selectHistoryEntry(id: string, checked: boolean): void {
    this.history.select(id, checked);
  }

  async importHistory(projectId: string): Promise<void> {
    await this.history.import(projectId);
    this.listing.refresh();
  }

  cancelHistoryImport(): void {
    this.history.cancel();
  }

  image(fileId: string) {
    return this.sessions.image(fileId);
  }

  holdImage(fileId: string): IDisposable {
    return this.sessions.holdImage(fileId);
  }

  retryImage(fileId: string): void {
    this.sessions.retryImage(fileId);
  }

  retryList(): void {
    this.listing.refresh();
  }

  conversation(id: string): IConversationModel | undefined {
    return this.retention.get(id)?.model;
  }

  session(id: string) {
    return this.sessions.session(`conversation:${id}`);
  }

  isMissing(id: string): boolean {
    const sync = this.session(id)?.sync;
    return (
      this.list.deleted.has(id) ||
      (sync?.status === 'error' && sync.error.code === StatusCode.conversationNotFound)
    );
  }

  open(id: string): IDisposable {
    if (this.list.deleted.has(id)) {
      return EmptyDispose;
    }
    const hold = this.retention.open(id);
    const panel = this.side.retain(id);
    this.loadSideTab(id);
    return makeSafeDisposable(() => {
      panel.dispose();
      hold.dispose();
    });
  }

  workspace(id: string) {
    return this.retention.get(id)?.workspace.model;
  }

  resources(id: string) {
    return this.retention.get(id)?.resources.model;
  }

  loadResources(id: string, older = false): void {
    void this.retention.get(id)?.resources.load(older);
  }

  usage(provider: Provider, conversationId: string) {
    return this.usageByScope.get(`${provider}:${conversationId}`);
  }

  loadUsage(provider: Provider, conversationId: string, force = false): void {
    const key = `${provider}:${conversationId}`;
    const previous = this.usageByScope.get(key);
    if (previous?.loading) {
      return;
    }
    const update = (state: ConversationUsageState) =>
      runInAction(() => {
        this.usageByScope.delete(key);
        this.usageByScope.set(key, state);
        if (this.usageByScope.size > 64) {
          const oldest = this.usageByScope.keys().next();
          if (!oldest.done) {
            this.usageByScope.delete(oldest.value);
          }
        }
      });
    update({ data: previous?.data, loading: true });
    void this.data.readUsage(provider, conversationId, force).then(
      (data) => update({ data, loading: false }),
      (error: unknown) =>
        update({ data: previous?.data, loading: false, error: describeError(error) }),
    );
  }

  previewChange(id: string, seq: number, index: number): void {
    void this.retention.get(id)?.resources.preview(seq, index);
  }

  browseWorkspace(id: string, path: string, grantId?: string): void {
    const manager = this.retention.get(id);
    const cwd = this.list.summaries.get(id)?.cwd ?? manager?.model.summary?.cwd;
    if (manager && (cwd || grantId)) {
      manager.workspace.list(cwd ?? '', path, grantId);
    }
  }

  previewWorkspaceFile(id: string, path: string, grantId?: string): void {
    const manager = this.retention.get(id);
    const cwd = this.list.summaries.get(id)?.cwd ?? manager?.model.summary?.cwd;
    if (manager && (cwd || grantId)) {
      manager.workspace.preview(cwd ?? '', path, grantId);
    }
  }

  async chooseSidePreview(id: string, kind: 'file' | 'directory'): Promise<void> {
    try {
      const chosen = await this.host.chooseWorkspaceResource(kind);
      if (!chosen) {
        return;
      }
      const { path, root, grantId } = await this.data.grantWorkspacePreview(id, chosen, kind);
      this.activateSideTab(id, {
        key: `grant:${grantId}:${path}`,
        kind: kind === 'file' ? 'file' : 'folder',
        path,
        grantId,
        root,
      });
    } catch (error) {
      this.side.report(id, error);
    }
  }

  sideLayout(id: string) {
    return this.side.get(id);
  }

  sideLayoutError(id: string) {
    return this.side.error(id);
  }

  setSideOpen(id: string, open: boolean): void {
    this.side.setOpen(id, open);
    this.loadSideTab(id);
  }

  setSideExpanded(id: string, expanded: boolean): void {
    this.side.setExpanded(id, expanded);
  }

  activateSideTab(id: string, tab: SideTab): void {
    this.side.activate(id, tab);
    this.loadSideTab(id);
  }

  closeSideTab(id: string, key: string): void {
    this.side.close(id, key);
    this.loadSideTab(id);
  }

  openAttachment(id: string, fileId: string, name: string): void {
    const row = this.list.summaries.get(id) ?? this.conversation(id)?.summary;
    const owner = row?.side?.sourceConversationId ?? id;
    this.activateSideTab(owner, { kind: 'attachment', key: `attachment:${fileId}`, fileId, name });
  }

  attachment(fileId: string) {
    return this.sessions.attachment(fileId);
  }

  holdAttachment(fileId: string): IDisposable {
    return this.sessions.holdAttachment(fileId);
  }

  attachmentPreview(fileId: string) {
    return this.sessions.attachmentPreview(fileId);
  }

  loadAttachment(fileId: string, reload = false): void {
    this.sessions.loadAttachment(fileId, reload);
  }

  async openTranscriptResource(id: string, href: string): Promise<ConversationError | undefined> {
    const origin = this.list.summaries.get(id) ?? this.conversation(id)?.summary;
    const owner = origin?.side?.sourceConversationId ?? id;
    if (/^https?:\/\//i.test(href)) {
      return this.openSideWebTab(owner, href)
        ? undefined
        : { message: conversationCoreMessages.t('invalidWebUrl') };
    }
    try {
      const root = origin?.cwd;
      if (!root || (owner !== id && root !== this.list.summaries.get(owner)?.cwd)) {
        throw new Error(conversationCoreMessages.t('fileOutsideWorkspace'));
      }
      const target = workspaceLink(href, root);
      const kind = target.kind === 'file' ? 'file' : 'directory';
      let resolved = await this.data.locateWorkspaceResource(owner, target.path, kind);
      if (
        'problem' in resolved &&
        resolved.problem === 'missing' &&
        kind === 'file' &&
        !target.path.startsWith('/')
      ) {
        const hints = workspaceLinkHints(this.session(id), root, target.path);
        if (hints.values.length || hints.incomplete) {
          resolved = await this.data.locateWorkspaceResource(
            owner,
            target.path,
            kind,
            hints.values,
            hints.incomplete,
          );
        }
      }
      if ('problem' in resolved) {
        return { message: workspaceLookupMessage(resolved.problem) };
      }
      const location = resolved.location;
      this.activateSideTab(owner, {
        ...target,
        path: location.path,
        root: location.root,
        grantId: location.grantId || undefined,
        key: location.grantId
          ? `grant:${location.grantId}:${location.path}`
          : `${target.kind}:${location.root}:${location.path}`,
      });
    } catch (error) {
      return describeError(error);
    }
    return undefined;
  }

  openSideWebTab(id: string, address: string): boolean {
    const url = webPreviewAddress(address);
    if (url && address.length <= 4096) {
      this.activateSideTab(id, { kind: 'web', key: `web:${url.href}`, url: url.href });
      return true;
    }
    return false;
  }

  updateWebPreview(command: WebPreviewCommand): Promise<void> {
    return this.webPreview.updateWebPreview(command);
  }

  private loadSideTab(id: string): void {
    const { active, open, tabs } = this.side.get(id);
    const tab = open ? tabs.find(({ key }) => key === active) : undefined;
    const manager = this.retention.get(id);
    if (!tab || !manager) {
      return;
    }
    if (tab.kind === 'resources') {
      this.loadResources(id);
    }
    if (tab.kind === 'changes') {
      void manager.resources.load(false).then(() => {
        const selected = this.side.get(id).active;
        if (selected === tab.key) {
          const current = this.side.get(id).tabs.find((entry) => entry.key === selected);
          if (current?.kind === 'changes') {
            this.loadSelectedChange(id, current.path);
          }
        }
      });
      this.loadSelectedChange(id, tab.path);
    }
    if (tab.kind === 'attachment') {
      this.loadAttachment(tab.fileId);
    }
    if (tab.kind === 'folder' || tab.kind === 'file') {
      const cwd = this.list.summaries.get(id)?.cwd ?? manager.model.summary?.cwd;
      if (cwd && tab.root && cwd !== tab.root && !tab.grantId) {
        return;
      }
      const root = cwd ?? tab.root;
      if (root && tab.kind === 'folder') {
        manager.workspace.list(cwd ?? '', tab.path, tab.grantId);
      } else if (root) {
        manager.workspace.preview(cwd ?? '', tab.path, tab.grantId);
      }
    }
  }

  private loadSelectedChange(id: string, path?: string): void {
    const resources = this.retention.get(id)?.resources;
    const entry = resources?.model.entries.find(
      (entry) => entry.kind === 'change' && (!path || entry.change.path === path),
    );
    if (
      entry?.kind === 'change' &&
      entry.change.hasDiff &&
      !resources?.model.changes.has(`${entry.seq}:${entry.change.index}`)
    ) {
      this.previewChange(id, entry.seq, entry.change.index);
    }
  }

  createSideFromDraft(key: string): void {
    void this.drafts.activateForSide(key, async (parent, clientRequestId) => {
      this.listing.receiveCreated(parent);
      const child = await this.data.createSideConversation({
        sourceConversationId: parent.conversationId,
        clientRequestId,
      });
      this.openCreatedSide(parent.conversationId, child);
    });
  }

  async createSideConversation(input: CreateSideConversationInput) {
    try {
      const row = await this.data.createSideConversation(input);
      this.openCreatedSide(input.sourceConversationId, row);
      return { id: row.conversationId };
    } catch (error) {
      return { error: describeError(error) };
    }
  }

  private openCreatedSide(parentId: string, row: ConversationSummary): void {
    this.listing.receiveCreated(row);
    this.activateSideTab(parentId, {
      key: `side:${row.conversationId}`,
      kind: 'side',
      conversationId: row.conversationId,
    });
  }

  async forkConversation(sourceId: string, turnId?: string) {
    const key = JSON.stringify([sourceId, turnId]);
    const clientRequestId = this.forkRequests.get(key) ?? crypto.randomUUID();
    this.forkRequests.set(key, clientRequestId);
    try {
      const created = await this.data.forkConversation({
        sourceConversationId: sourceId,
        sourceTurnId: turnId,
        clientRequestId,
      });
      this.forkRequests.delete(key);
      this.listing.receiveCreated(created);
      return { id: created.conversationId };
    } catch (error) {
      return { error: describeError(error) };
    }
  }

  retry(id: string): void {
    this.retention.get(id)?.retry();
  }

  createDraft(directory?: string, storageKey?: string): string {
    this.loadProviders();
    const key = this.drafts.create(
      this.providers.providers.find(({ available }) => available)?.provider,
      directory || this.list.defaultDirectory,
      storageKey,
    );
    const draft = this.drafts.get(key);
    if (draft) {
      this.loadModels(draft.provider);
    }
    return key;
  }

  landingDraftKey(scope: object): string | undefined {
    return this.landingDrafts.get(scope);
  }

  renewLandingDraft(scope: object & { readonly persistenceKey?: string }): void {
    const previous = this.landingDrafts.get(scope);
    if (previous) {
      this.drafts.discard(previous);
    }
    const next = this.createDraft(undefined, landingKey(scope.persistenceKey));
    runInAction(() => this.landingDrafts.set(scope, next));
  }

  releaseLandingDraft(scope: object & { readonly persistenceKey?: string }): void {
    const key = this.landingDrafts.get(scope) ?? landingKey(scope.persistenceKey);
    if (key) {
      this.drafts.discard(key);
      runInAction(() => this.landingDrafts.delete(scope));
    }
  }

  async chooseProjectFolder() {
    try {
      const directory = await this.host.chooseDirectory();
      if (directory) {
        return await this.listing.addFolderProject(directory);
      }
      return undefined;
    } catch (error) {
      runInAction(() => {
        this.listing.model.error = describeError(error);
      });
      return undefined;
    }
  }

  setProjectHidden(id: string, hidden: boolean): boolean {
    return this.listing.setProjectHidden(id, hidden);
  }

  setProjectPinned(id: string, pinned: boolean): boolean {
    return this.listing.setProjectPinned(id, pinned);
  }

  draft(key: string): INewConversationModel | undefined {
    return this.drafts.get(key);
  }

  draftPreview(id: string): string | undefined {
    const composer =
      this.drafts.get(id) || this.retention.get(id) ? this.input.composer(id) : undefined;
    if (composer && !composer.queueEdit) {
      const text = composer.text.trim();
      return (
        text ||
        (composer.quote ||
        composer.attachments.size ||
        composer.paths.size ||
        composer.references.length
          ? ''
          : undefined)
      );
    }
    try {
      const editor = this.draftData.read(id).editor;
      const draft = editor?.queueEdit?.original ?? editor;
      const text = draft?.text.trim();
      return (
        text ||
        (draft &&
        (draft.quote || draft.files.length || draft.paths.length || draft.references?.length)
          ? ''
          : undefined)
      );
    } catch (error) {
      globalThis.reportError(
        new Error('Unable to read conversation draft preview', { cause: error }),
      );
      return undefined;
    }
  }

  discardDraft(key: string): void {
    this.drafts.discard(key);
  }

  selectDraftProvider(key: string, provider: Provider): boolean {
    if (
      !this.providers.providers.some((agent) => agent.provider === provider && agent.available) ||
      !this.drafts.setProvider(key, provider)
    ) {
      return false;
    }
    this.loadModels(provider);
    return true;
  }

  selectModel(id: string, provider: Provider, model: string, reasoningEffort: string): void {
    const draft = this.drafts.get(id);
    if (
      draft?.creating ||
      draft?.uncertain ||
      draft?.conversationId ||
      this.input.composer(id).savingPermission
    ) {
      return;
    }
    const currentProvider = draft?.provider ?? this.conversation(id)?.summary?.provider;
    if (provider !== currentProvider && !this.selectDraftProvider(id, provider)) {
      return;
    }
    const changedModel = model !== this.input.composer(id).settings.model;
    this.setSettings(id, {
      model,
      reasoningEffort,
      ...(changedModel ? { serviceTier: '' } : {}),
    });
  }

  async chooseDirectory(id: string): Promise<void> {
    if (this.drafts.get(id)) {
      await this.drafts.chooseDirectory(id);
      return;
    }
    await this.run(id, async () => {
      const cwd = await this.host.chooseDirectory();
      if (cwd !== undefined) {
        await this.data.setDirectory(id, cwd);
      }
    });
  }

  setDraftDirectory(key: string, cwd: string): void {
    this.drafts.setDirectory(key, cwd);
  }

  composer(id: string) {
    return this.input.composer(id);
  }

  canSend(id: string): boolean {
    return this.drafts.get(id) ? this.drafts.canSend(id) : this.input.canSend(id);
  }
  setText(id: string, text: string): void {
    this.input.setText(id, text);
  }

  foldPastedText(id: string, text: string): boolean {
    return this.input.foldPastedText(id, text);
  }

  restorePastedText(id: string, key: string): Promise<boolean> {
    return this.input.restorePastedText(id, key);
  }
  insertReference(id: string, text: string, reference: ConversationReference): void {
    if (this.list.summaries.has(reference.id)) {
      this.input.insertReference(id, text, reference);
      return;
    }
    this.input.setText(id, text);
  }
  setQuote(id: string, quote?: string): void {
    this.input.setQuote(id, quote);
  }
  addFiles(id: string, files: readonly File[]): void {
    this.input.addFiles(id, files);
  }
  removeAttachment(id: string, key: string): void {
    this.input.removeAttachment(id, key);
  }

  setSettings(id: string, patch: Partial<Settings>): void {
    const { permissionMode, ...modelSettings } = patch;
    if (Object.keys(modelSettings).length) {
      this.saveModelSettings(id, modelSettings);
    }
    if (permissionMode) {
      void this.savePermission(id, permissionMode);
    }
  }

  private saveModelSettings(id: string, patch: Partial<Omit<Settings, 'permissionMode'>>): void {
    const provider =
      this.drafts.get(id)?.provider ??
      this.list.summaries.get(id)?.provider ??
      this.conversation(id)?.summary?.provider;
    try {
      if (provider) {
        this.drafts.remember(provider, { ...this.input.composer(id).settings, ...patch }, true);
      }
      this.input.setSettings(id, patch);
    } catch (error) {
      this.input.reportSettingsError(id, error);
    }
  }

  private async savePermission(id: string, mode: Settings['permissionMode']): Promise<void> {
    const draft = this.drafts.get(id);
    const summary = this.list.summaries.get(id) ?? this.conversation(id)?.summary;
    const provider = draft?.provider ?? summary?.provider;
    if (
      !provider ||
      draft?.creating ||
      draft?.uncertain ||
      draft?.conversationId ||
      summary?.status === 'running' ||
      summary?.archived
    ) {
      return;
    }
    if (await this.input.savePermission(id, provider, mode, Boolean(draft))) {
      this.drafts.rememberPermission(provider, mode);
    }
  }

  send(id: string, intent: 'send' | 'steer' = 'send'): void {
    if (this.drafts.get(id)) {
      void this.drafts.send(id);
      return;
    }
    const manager = this.retention.get(id);
    if (!manager || !this.input.canSend(id)) {
      return;
    }
    const composer = this.input.composer(id);
    if (composer.queueEdit) {
      const edit = this.input.prepareQueueEdit(id);
      if (edit) {
        const hold = this.retention.open(id);
        void this.sessions
          .updateQueue(
            manager.key,
            { type: 'replace', submissionId: edit.submissionId, item: edit.item },
            edit.revision,
          )
          .then((saved) => this.input.finishQueueEdit(id, saved))
          .finally(() => hold.dispose());
      }
      return;
    }
    const command = composer.text;
    if (
      intent === 'send' &&
      command.trim() === '/compact' &&
      !composer.quote &&
      !composer.attachments.size &&
      !composer.paths.size
    ) {
      void this.compact(id).then((accepted) => {
        if (accepted && this.input.composer(id).text === command) {
          this.input.setText(id, '');
        }
      });
      return;
    }
    const provider = this.list.summaries.get(id)?.provider ?? manager.model.summary?.provider;
    if (provider) {
      this.drafts.remember(provider, this.input.composer(id).settings);
    }
    const requestId = crypto.randomUUID();
    const submitOnly = intent === 'send';
    this.input.stage(id, requestId, submitOnly, (submission) => {
      if (!this.sessions.send(manager.key, submission, intent, requestId, true)) {
        throw new Error(this.sessions.session(manager.key)?.commandError?.message);
      }
    });
  }

  async stopBackgroundTasks(id: string): Promise<ConversationError | undefined> {
    try {
      await this.data.stopBackgroundTasks(id);
      return undefined;
    } catch (error) {
      return describeError(error);
    }
  }

  interrupt(id: string): void {
    this.sessions.interrupt(`conversation:${id}`);
  }

  async compact(id: string): Promise<boolean> {
    const manager = this.retention.get(id);
    if (!manager) {
      return false;
    }
    const hold = this.retention.open(id);
    try {
      return await manager.commands.compact();
    } finally {
      hold.dispose();
    }
  }

  async editQueued(id: string, submissionId: string, revision: number): Promise<boolean> {
    const manager = this.retention.get(id);
    const submission = this.session(id)?.submissions.get(submissionId);
    if (
      !manager ||
      !submission ||
      submission.status !== 'queued' ||
      this.session(id)?.queue.revision !== revision
    ) {
      return false;
    }
    return this.input.beginQueueEdit(id, submissionId, revision, submission.item);
  }

  cancelQueuedEdit(id: string): void {
    this.input.cancelQueueEdit(id);
  }

  setDirectory(id: string, cwd: string): void {
    void this.run(id, () => this.data.setDirectory(id, cwd));
  }

  async rename(id: string, title: string): Promise<ConversationError | undefined> {
    try {
      await this.data.updateConversation(id, { title });
    } catch (error) {
      return describeError(error);
    }
    return undefined;
  }

  async archive(id: string, archived: boolean): Promise<ConversationError | undefined> {
    try {
      await this.data.updateConversation(id, { archived });
    } catch (error) {
      return describeError(error);
    }
    return undefined;
  }

  setSectionExpanded(kind: ConversationSection['kind'], open: boolean): void {
    this.listing.setSectionExpanded(kind, open);
  }

  pin(id: string, pinned: boolean): void {
    void this.run(id, () => this.data.updateConversation(id, { pinned }));
  }

  completionShown(id: string, shown: CompletionPosition): void {
    this.sessions.completionShown(`conversation:${id}`, shown);
  }
  markCompletionRead(id: string, shown: CompletionPosition): void {
    void this.listing.markCompletionRead(id, shown);
  }

  remove(id: string): void {
    void this.run(id, () => this.data.deleteConversation(id));
  }

  loadProviders(): void {
    void this.catalog.loadProviders().then(() => {
      const provider = this.providers.providers.find(({ available }) => available)?.provider;
      if (provider && this.drafts.supplyDefaultProvider(provider)) {
        this.loadModels(provider);
      }
    });
  }
  loadModels(provider: Provider): void {
    void this.catalog.loadModels(provider);
  }

  private async run(id: string, command: () => Promise<void>): Promise<void> {
    const manager = this.retention.get(id);
    if (manager) {
      await manager.commands.run(command);
      return;
    }
    try {
      await command();
    } catch (error) {
      runInAction(() => {
        this.listing.model.error = describeError(error);
      });
    }
  }
}

function landingKey(key: string | undefined): string | undefined {
  return key && `landing:${key}`;
}
