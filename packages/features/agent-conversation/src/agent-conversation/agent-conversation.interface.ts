import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';
import type {
  Answer,
  ConversationSummary,
  Interaction,
  Item,
  ItemKind,
  ItemStatus,
  Message,
  Provider,
  ProviderModel,
  ProviderRuntime,
  Queue,
  Settings,
  Submission,
  SubmitItem,
  Turn,
} from '@batonai/data-service';
import type { IComposerModel } from '../composer/composer.interface';

export type { IComposerModel } from '../composer/composer.interface';

export interface ConversationError {
  readonly code?: number;
  readonly message: string;
  readonly traceId?: string;
}

export type SyncState =
  | { readonly status: 'loading' | 'live' | 'catching_up' }
  | { readonly status: 'error'; readonly error: ConversationError };

export interface IConversationListModel {
  readonly summaries: ReadonlyMap<string, ConversationSummary>;
  readonly deleted: ReadonlyMap<string, number>;
  readonly listSeq: number;
  readonly status: 'loading' | 'ready' | 'error';
  readonly error?: ConversationError;
  readonly ids: readonly string[];
}

export interface IConversationModel {
  readonly settings: Settings;
  readonly seq: number;
  readonly turnIds: readonly string[];
  readonly turns: ReadonlyMap<string, ITurnModel>;
  readonly items: ReadonlyMap<string, IItemModel>;
  readonly messages: ReadonlyMap<string, IMessageModel>;
  readonly interactions: ReadonlyMap<string, IInteractionModel>;
  readonly submissions: ReadonlyMap<string, Submission>;
  readonly queue: Queue;
  readonly hasOlderTurns: boolean;
  readonly sync: SyncState;
  readonly pending: ReadonlyMap<string, IPendingMessageModel>;
  readonly pendingApprovalIds: readonly string[];
  readonly commandError?: ConversationError;
  readonly olderError?: ConversationError;
}

export type TurnRow =
  | { type: 'user_message'; id: string }
  | { type: 'assistant_text'; id: string; reasoningIds: string[] }
  | { type: 'tool_group'; ids: string[] }
  | { type: 'interaction'; id: string };

export interface ITurnModel {
  readonly turn: Turn;
  readonly itemIds: readonly string[];
  readonly messageIds: readonly string[];
  readonly interactionIds: readonly string[];
  readonly stopping: boolean;
  readonly stopError?: ConversationError;
  readonly rows: readonly TurnRow[];
  readonly showProcessing: boolean;
  readonly finalItemId?: string;
  readonly workCollapsed: boolean;
}

export interface IItemModel {
  readonly kind: ItemKind;
  readonly status: ItemStatus;
  readonly parentItemId?: string;
  readonly firstSeq: number;
  readonly text: string;
  readonly output: string;
  readonly data: Omit<Item, 'itemId' | 'kind' | 'status' | 'parentItemId' | 'text' | 'output'>;
  readonly lastSeq: number;
}

export interface IMessageModel {
  readonly message: Message;
}
export interface IInteractionModel {
  readonly interaction: Interaction;
  readonly answering: boolean;
  readonly error?: ConversationError;
}

export interface IPendingMessageModel {
  readonly key: string;
  readonly content: SubmitItem;
  readonly status: 'sending' | 'failed';
  readonly error?: ConversationError;
  readonly submissionId?: string;
  readonly messageId?: string;
}

export interface INewConversationModel {
  readonly key: string;
  readonly provider: Provider;
  readonly cwd: string;
  readonly creating: boolean;
  readonly error?: ConversationError;
}

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';
export interface IProviderCatalogModel {
  readonly providers: readonly ProviderRuntime[];
  readonly models: ReadonlyMap<Provider, readonly ProviderModel[]>;
  readonly providersStatus: LoadState;
  readonly modelStatuses: ReadonlyMap<Provider, LoadState>;
  readonly providersError?: ConversationError;
  readonly modelErrors: ReadonlyMap<Provider, ConversationError>;
}

/** Provides observable conversation state and starts commands. Holds from open must be disposed. */
export interface IAgentConversationService extends BrandedService {
  readonly list: IConversationListModel;
  readonly providers: IProviderCatalogModel;
  readonly onDidCreateConversation: Event<[key: string, conversationId: string]>;
  readonly onDidDeleteConversation: Event<[conversationId: string]>;
  conversation(id: string): IConversationModel | undefined;
  open(id: string): IDisposable;
  loadOlder(id: string): Promise<void>;
  retry(id: string): void;
  createDraft(): string;
  draft(key: string): INewConversationModel | undefined;
  discardDraft(key: string): void;
  chooseDirectory(idOrKey: string): Promise<void>;
  composer(idOrKey: string): IComposerModel;
  setText(idOrKey: string, text: string): void;
  addFiles(idOrKey: string, files: readonly File[]): void;
  removeAttachment(idOrKey: string, key: string): void;
  setSettings(idOrKey: string, patch: Partial<Settings>): void;
  send(idOrKey: string): void;
  resend(id: string, target: { pendingKey: string } | { turnId: string }): void;
  interrupt(id: string): void;
  answer(id: string, interactionId: string, answer: Answer): void;
  resumeQueue(id: string): void;
  removeQueued(id: string, submissionId: string): void;
  setDirectory(id: string, cwd: string): void;
  rename(id: string, title: string): void;
  archive(id: string, archived: boolean): void;
  remove(id: string): void;
  loadProviders(): void;
  loadModels(provider: Provider): void;
}

export const IAgentConversationService = createServiceId<IAgentConversationService>()(
  'agentConversationService',
);
