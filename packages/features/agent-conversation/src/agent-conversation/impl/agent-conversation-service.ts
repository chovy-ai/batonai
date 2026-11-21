import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, EmptyDispose, type IDisposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  type Answer,
  IAgentConversationDataService,
  type Provider,
  type Settings,
} from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { IComposerService } from '../../composer/composer.interface';
import type {
  IAgentConversationService,
  IConversationListModel,
  IConversationModel,
  INewConversationModel,
  IProviderCatalogModel,
} from '../agent-conversation.interface';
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
  ] as const;
  declare readonly _serviceBrand: undefined;

  private readonly catalog: ProviderCatalogManager;
  private readonly listing: ListManager;
  private readonly retention: RetentionManager;
  private readonly drafts: NewConversationManager;
  private readonly didCreate = this._register(new Emitter<[string, string]>());
  private readonly didDelete = this._register(new Emitter<[string]>());
  readonly onDidCreateConversation = this.didCreate.event;
  readonly onDidDeleteConversation = this.didDelete.event;
  readonly list: IConversationListModel;
  readonly providers: IProviderCatalogModel;

  constructor(
    instantiation: IInstantiationService,
    private readonly input: IComposerService,
    private readonly data: IAgentConversationDataService,
    private readonly host: IHostFileService,
  ) {
    super();
    this.retention = this._register(instantiation.createInstance(RetentionManager));
    this.drafts = this._register(
      instantiation.createInstance(NewConversationManager, this.retention, (key, id) =>
        this.didCreate.fire(key, id),
      ),
    );
    this.catalog = this._register(instantiation.createInstance(ProviderCatalogManager));
    this.listing = this._register(
      instantiation.createInstance(ListManager, (id) => {
        this.retention.remove(id);
        this.input.release(id);
        this.didDelete.fire(id);
      }),
    );
    this.list = this.listing.model;
    this.providers = this.catalog.model;
  }

  start(): void {
    this.listing.start();
  }

  conversation(id: string): IConversationModel | undefined {
    return this.retention.get(id)?.model;
  }

  open(id: string): IDisposable {
    return this.list.deleted.has(id) ? EmptyDispose : this.retention.open(id);
  }

  loadOlder(id: string): Promise<void> {
    return this.retention.get(id)?.loadOlder() ?? Promise.resolve();
  }

  retry(id: string): void {
    this.retention.get(id)?.retry();
  }

  createDraft(): string {
    this.loadProviders();
    return this.drafts.create(
      this.providers.providers.find(({ available }) => available)?.provider ?? 'claude',
    );
  }

  draft(key: string): INewConversationModel | undefined {
    return this.drafts.get(key);
  }

  discardDraft(key: string): void {
    this.drafts.discard(key);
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

  composer(id: string) {
    return this.input.composer(id);
  }
  setText(id: string, text: string): void {
    this.input.setText(id, text);
  }
  addFiles(id: string, files: readonly File[]): void {
    this.input.addFiles(id, files);
  }
  removeAttachment(id: string, key: string): void {
    this.input.removeAttachment(id, key);
  }

  setSettings(id: string, patch: Partial<Settings>): void {
    this.input.setSettings(id, patch, this.drafts.get(id) ? undefined : id);
  }

  send(id: string): void {
    if (this.drafts.get(id)) {
      void this.drafts.send(id);
      return;
    }
    const manager = this.retention.get(id);
    if (!manager || !this.input.canSend(id)) {
      return;
    }
    const provider = this.list.summaries.get(id)?.provider;
    if (provider) {
      this.drafts.remember(provider, this.input.composer(id).settings);
    }
    const { content, sentSettings } = this.input.take(id);
    void manager.commands.send({ ...content, ...sentSettings });
  }

  resend(id: string, target: { pendingKey: string } | { turnId: string }): void {
    this.retention.get(id)?.commands.resend(target);
  }

  interrupt(id: string): void {
    void this.retention.get(id)?.commands.interrupt();
  }

  answer(id: string, interactionId: string, answer: Answer): void {
    void this.retention.get(id)?.commands.answer(interactionId, answer);
  }

  resumeQueue(id: string): void {
    void this.retention.get(id)?.commands.updateQueue({ type: 'resume' });
  }

  removeQueued(id: string, submissionId: string): void {
    void this.retention.get(id)?.commands.updateQueue({ type: 'remove', submissionId });
  }

  setDirectory(id: string, cwd: string): void {
    void this.run(id, () => this.data.setDirectory(id, cwd));
  }

  rename(id: string, title: string): void {
    void this.run(id, () => this.data.updateConversation(id, { title }));
  }

  archive(id: string, archived: boolean): void {
    void this.run(id, () => this.data.updateConversation(id, { archived }));
  }

  remove(id: string): void {
    void this.run(id, () => this.data.deleteConversation(id));
  }

  loadProviders(): void {
    void this.catalog.loadProviders();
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
