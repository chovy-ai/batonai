import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable, MutableDisposable } from '@batonai/bedrock/dispose';
import {
  type ConversationEvent,
  IAgentConversationDataService,
  IConversationDraftDataService,
  type Provider,
  type TurnNavigationQuery,
} from '@batonai/data-service';
import { ISessionBaseService, type SessionHandlers } from '@batonai/session-base';
import { defaultSettings } from '../../common/settings';
import { IComposerService } from '../../composer/composer.interface';
import { ConversationCommandManager } from './conversation-command-manager';
import { ConversationModel } from './conversation-model';
import { ConversationResourcesManager } from './conversation-resources-manager';
import { conversationSessionSource } from './conversation-session-source';
import { ConversationWorkspaceManager } from './conversation-workspace-manager';
export class ConversationManager extends Disposable {
  static readonly deps = [
    IAgentConversationDataService,
    IConversationDraftDataService,
    IComposerService,
    ISessionBaseService,
    IInstantiationService,
  ] as const;
  readonly key: string;
  model!: ConversationModel;
  readonly commands: ConversationCommandManager;
  readonly workspace: ConversationWorkspaceManager;
  readonly resources: ConversationResourcesManager;
  private readonly hold = this._register(new MutableDisposable<IDisposable>());
  constructor(
    readonly id: string,
    private readonly onSnapshot: (provider: Provider) => void,
    private readonly handlers: SessionHandlers,
    private readonly data: IAgentConversationDataService,
    private readonly drafts: IConversationDraftDataService,
    private readonly composer: IComposerService,
    private readonly sessions: ISessionBaseService,
    instantiation: IInstantiationService,
  ) {
    super();
    this.key = `conversation:${id}`;
    this.commands = this._register(
      instantiation.createInstance(ConversationCommandManager, id, this.key),
    );
    this.workspace = this._register(instantiation.createInstance(ConversationWorkspaceManager, id));
    this.resources = this._register(instantiation.createInstance(ConversationResourcesManager, id));
  }
  start(): void {
    this.composer.init(this.id, defaultSettings);
    this.hold.value = this.sessions.open(this.key, {
      source: conversationSessionSource(this.id, this.data, this.drafts),
      handlers: {
        ...this.handlers,
        snapshotApplied: (snapshot) => {
          this.model.summary = snapshot.conversation;
          this.model.settings = snapshot.settings;
          this.composer.receiveSettings(this.id, snapshot.settings);
          this.onSnapshot(snapshot.conversation.provider);
        },
        eventsApplied: (events) => {
          for (const event of events) {
            if (event.type === 'conversation.updated' && event.payload.settings) {
              this.model.settings = { ...this.model.settings, ...event.payload.settings };
              this.composer.receiveSettings(this.id, this.model.settings);
            }
          }
          if (events.some(changesResources)) {
            this.resources.refreshIfOpened();
          }
        },
      },
    });
    const session = this.sessions.session(this.key);
    if (session && !this.model) {
      this.model = new ConversationModel(session);
    }
  }
  stop(): void {
    this.hold.clear();
  }
  ready(retry = false): Promise<boolean> {
    return this.sessions.ready(this.key, retry);
  }
  refresh(authoritative = false): void {
    this.sessions.refresh(this.key, authoritative);
  }
  retry(): void {
    this.sessions.retry(this.key);
  }
  loadOlder(): Promise<void> {
    return this.sessions.loadOlder(this.key);
  }
  readTurnNavigation(query: TurnNavigationQuery) {
    return this.sessions.readTurnNavigation(this.key, query);
  }
  override dispose(): void {
    this.stop();
    this.sessions.destroy(this.key);
    this.composer.release(this.id);
    super.dispose();
  }
}
function changesResources(event: ConversationEvent): boolean {
  return event.type === 'message.created'
    ? event.payload.files.length > 0
    : event.type === 'item.completed' &&
        Boolean(event.payload.fileId || event.payload.changes?.length);
}
