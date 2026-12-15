import { Disposable } from '@batonai/bedrock/dispose';
import {
  ICloudStreamService,
  ICloudTransportService,
  IDaemonStreamService,
  type IDaemonSubscription,
  IDaemonTransportService,
} from '@batonai/infra';
import { AgentConversationService } from '@batonai/proto/daemon/v1/agent-conversation';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import { ICloudSandboxDataService } from '../../cloud-sandbox-data';
import { mapAttachment } from '../../common/attachment';
import {
  decodeJson,
  parse,
  providerSchema,
  required,
  sequence,
} from '../../common/daemon-response';
import { mapFile } from '../../common/file-ref';
import {
  AgentConversationDataError,
  type Answer,
  type CompletionPosition,
  type ConversationListSegment,
  type ConversationPush,
  type ConversationResource,
  type ConversationSearchPage,
  type ConversationSegmentPage,
  type ConversationSummary,
  type ConversationUsage,
  type CreateSideConversationInput,
  type FolderProject,
  type ForkConversationInput,
  type IAgentConversationDataService,
  type ListPush,
  type NativeImportOutcome,
  type NativeImportPage,
  type PermissionMode,
  type Provider,
  type QueueAction,
  type Settings,
  type SubmitInput,
  type TurnNavigationQuery,
  type WorkspaceDirectory,
  type WorkspaceLookupResult,
  type WorkspacePreview,
  type WorkspacePreviewGrant,
} from '../contract/agent-conversation-data.interface';
import {
  encodeAnswer,
  encodeInput,
  mapEvent,
  mapMessage,
  mapQueue,
  mapSnapshot,
  mapSubmission,
  mapSummary,
  mapTurn,
  mapTurnContent,
} from './agent-conversation-mapper';
import {
  conversationPush,
  fileEditKind,
  itemStatus,
  listPush,
  permissionSchema,
} from './agent-conversation-schema';
import {
  answerCloudInteraction,
  type CloudConversationDeps,
  compactCloudConversation,
  createCloudConversation,
  deleteCloudConversation,
  getCloudConversation,
  interruptCloudTurn,
  listCloudConversations,
  listCloudConversationsSegment,
  listCloudEvents,
  listCloudResources,
  saveCloudProviderPermission,
  searchCloudConversations,
  steerCloudConversation,
  stopCloudBackgroundTasks,
  submitCloudMessage,
  subscribeCloudConversation,
  subscribeCloudConversations,
  updateCloudConversation,
  updateCloudQueue,
  updateCloudSettings,
} from './cloud-agent-conversation-adapter';

export class AgentConversationDataService
  extends Disposable
  implements IAgentConversationDataService
{
  static readonly deps = [
    IDaemonTransportService,
    IDaemonStreamService,
    ICloudTransportService,
    ICloudStreamService,
    ICloudSandboxDataService,
  ] as const;
  declare readonly _serviceBrand: undefined;

  constructor(
    private readonly transport: IDaemonTransportService,
    private readonly stream: IDaemonStreamService,
    private readonly cloudTransport: ICloudTransportService,
    private readonly cloudStream: ICloudStreamService,
    private readonly cloudSandbox: ICloudSandboxDataService,
  ) {
    super();
  }

  private get cloudDeps(): CloudConversationDeps | undefined {
    if (!this.cloudTransport.configured || !this.cloudTransport.authenticated) {
      return undefined;
    }
    return {
      cloud: this.cloudTransport,
      stream: this.cloudStream,
      sandbox: this.cloudSandbox,
    };
  }

  private client() {
    return this.transport.createClient(AgentConversationService);
  }

  async readUsage(
    provider: Provider,
    conversationId: string,
    force: boolean,
  ): Promise<ConversationUsage> {
    if (this.cloudDeps) {
      return { windows: [], stale: false };
    }
    const client = await this.client();
    const usage = required(await client.readUsage({ provider, conversationId, force }));
    const context = usage.context;
    return {
      context: context && {
        usedTokens: sequence(context.usedTokens),
        limitTokens: context.limitTokens === undefined ? undefined : sequence(context.limitTokens),
        model: context.model || undefined,
      },
      plan: usage.plan || undefined,
      windows: usage.windows.map(({ id, label, usedPercent, resetsAt }) => ({
        id,
        label,
        usedPercent,
        resetsAt: resetsAt && timestampDate(resetsAt).toISOString(),
      })),
      accountUpdatedAt:
        usage.accountUpdatedAt && timestampDate(usage.accountUpdatedAt).toISOString(),
      stale: usage.stale,
      accountUnavailable: usage.accountUnavailable,
    };
  }

  async stopBackgroundTasks(conversationId: string): Promise<void> {
    const cloud = this.cloudDeps;
    if (cloud) {
      return stopCloudBackgroundTasks(cloud, conversationId);
    }
    const client = await this.client();
    await client.stopBackgroundTasks({ conversationId });
  }

  async listConversationsSegment(
    segment: ConversationListSegment,
    options?: { cursor?: string; limit?: number; signal?: AbortSignal },
  ): Promise<ConversationSegmentPage> {
    const cloud = this.cloudDeps;
    if (cloud) {
      return listCloudConversationsSegment(cloud, segment, options);
    }
    const client = await this.client();
    const { conversations, providerPermissions, nextCursor } = required(
      await client.listConversations(
        {
          segment,
          cursor: options?.cursor ?? '',
          limit: options?.limit ?? 0,
        },
        { signal: options?.signal },
      ),
    );
    return {
      conversations: conversations.map(mapSummary),
      nextCursor: nextCursor || undefined,
      providerPermissions: Object.fromEntries(
        providerPermissions.map(({ provider, permissionMode }) => [
          parse(providerSchema, provider),
          parse(permissionSchema, permissionMode),
        ]),
      ),
    };
  }

  async searchConversations(
    query: string,
    options?: { cursor?: string; limit?: number; signal?: AbortSignal },
  ): Promise<ConversationSearchPage> {
    const cloud = this.cloudDeps;
    if (cloud) {
      return searchCloudConversations(cloud, query, options);
    }
    const client = await this.client();
    const { conversations, nextCursor } = required(
      await client.searchConversations(
        {
          query,
          cursor: options?.cursor ?? '',
          limit: options?.limit ?? 0,
        },
        { signal: options?.signal },
      ),
    );
    return {
      conversations: conversations.map(mapSummary),
      nextCursor: nextCursor || undefined,
    };
  }

  async listConversations(_afterListSeq = 0, signal?: AbortSignal) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return listCloudConversations(cloud, signal);
    }
    const [pinned, recent, archived] = await Promise.all([
      this.listConversationsSegment('pinned', { signal }),
      this.listConversationsSegment('recent', { signal }),
      this.listConversationsSegment('archived', { signal }),
    ]);
    const byId = new Map<string, ConversationSummary>();
    for (const item of [
      ...pinned.conversations,
      ...recent.conversations,
      ...archived.conversations,
    ]) {
      byId.set(item.conversationId, item);
    }
    return {
      listSeq: 0,
      conversations: [...byId.values()],
      projects: [],
      providerPermissions: recent.providerPermissions ?? pinned.providerPermissions,
      nextCursors: {
        ...(pinned.nextCursor ? { pinned: pinned.nextCursor } : {}),
        ...(recent.nextCursor ? { recent: recent.nextCursor } : {}),
        ...(archived.nextCursor ? { archived: archived.nextCursor } : {}),
      },
    };
  }

  async addFolderProject(_path: string): Promise<FolderProject> {
    throw new AgentConversationDataError('invalid-response');
  }

  async getConversation(conversationId: string, turnLimit: number, signal?: AbortSignal) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return getCloudConversation(cloud, conversationId, signal);
    }
    const client = await this.client();
    return mapSnapshot(await client.getConversation({ conversationId, turnLimit }, { signal }));
  }

  async listTurns(
    conversationId: string,
    beforeIndex: number,
    limit: number,
    signal?: AbortSignal,
  ) {
    if (this.cloudDeps) {
      return { turns: [], hasOlderTurns: false };
    }
    const client = await this.client();
    const { turns, hasOlderTurns } = required(
      await client.listTurns(
        { conversationId, beforeIndex: BigInt(beforeIndex), limit },
        { signal },
      ),
    );
    return { turns: turns.map(mapTurnContent), hasOlderTurns };
  }

  async getTurnNavigation(
    conversationId: string,
    query: TurnNavigationQuery,
    signal?: AbortSignal,
  ) {
    const client = await this.client();
    const page = required(
      await client.getTurnNavigation(
        {
          conversationId,
          beforeIndex: BigInt(query.beforeIndex ?? 0),
          afterIndex: BigInt(query.afterIndex ?? 0),
          aroundIndex: BigInt(query.aroundIndex ?? 0),
          limit: query.limit,
          includeTurns: query.includeTurns,
        },
        { signal },
      ),
    );
    return {
      count: sequence(page.count),
      entries: page.entries.map(({ turnId, index, preview }) => ({
        turnId,
        index: sequence(index),
        preview,
      })),
      turns: page.turns.map(mapTurnContent),
      hasEarlier: page.hasEarlier,
      hasLater: page.hasLater,
    };
  }

  async listWorkspaceDirectory(
    _conversationId: string,
    _path: string,
    _signal?: AbortSignal,
    _grantId?: string,
  ): Promise<WorkspaceDirectory> {
    throw new AgentConversationDataError('invalid-response');
  }

  async readWorkspaceFile(
    _conversationId: string,
    _path: string,
    _signal?: AbortSignal,
    _grantId?: string,
  ): Promise<WorkspacePreview> {
    throw new AgentConversationDataError('invalid-response');
  }

  async locateWorkspaceResource(
    _conversationId: string,
    _path: string,
    _kind: WorkspacePreviewGrant['kind'],
    _hints: readonly string[] = [],
    _incomplete = false,
  ): Promise<WorkspaceLookupResult> {
    throw new AgentConversationDataError('invalid-response');
  }

  async grantWorkspacePreview(
    _conversationId: string,
    _path: string,
    _kind: WorkspacePreviewGrant['kind'],
  ): Promise<WorkspacePreviewGrant> {
    throw new AgentConversationDataError('invalid-response');
  }

  async listEvents(conversationId: string, afterSeq: number, limit: number, signal?: AbortSignal) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return listCloudEvents(cloud, conversationId, afterSeq, limit, signal);
    }
    const client = await this.client();
    const { events, lastSeq } = required(
      await client.listEvents({ conversationId, afterSeq: BigInt(afterSeq), limit }, { signal }),
    );
    return { events: events.map(mapEvent), lastSeq: sequence(lastSeq) };
  }

  async getQueue(conversationId: string, signal?: AbortSignal) {
    if (this.cloudDeps) {
      return { queue: { revision: 0, paused: false, submissionIds: [] }, submissions: [] };
    }
    const client = await this.client();
    const { queue, submissions } = required(await client.getQueue({ conversationId }, { signal }));
    return { queue: mapQueue(queue), submissions: submissions.map(mapSubmission) };
  }

  async createConversation(input: {
    provider: Provider;
    cwd: string;
    settings: Partial<Settings>;
    input?: SubmitInput;
    clientRequestId?: string;
  }) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return createCloudConversation(cloud, input);
    }
    const client = await this.client();
    return mapSummary(
      required(
        await client.createConversation({
          provider: input.provider,
          settings: input.settings,
          input: input.input ? encodeInput(input.input) : undefined,
          clientRequestId: input.clientRequestId,
        }),
      ).conversation,
    );
  }

  async createSideConversation(_input: CreateSideConversationInput): Promise<ConversationSummary> {
    throw new AgentConversationDataError('invalid-response');
  }

  async forkConversation(_input: ForkConversationInput): Promise<ConversationSummary> {
    throw new AgentConversationDataError('invalid-response');
  }

  async compactConversation(conversationId: string, clientRequestId: string): Promise<string> {
    const cloud = this.cloudDeps;
    if (cloud) {
      return compactCloudConversation(cloud, conversationId);
    }
    const client = await this.client();
    return required(await client.compactConversation({ conversationId, clientRequestId })).turnId;
  }

  async listNativeHistory(
    _provider: Provider,
    _cursor = '',
    _signal?: AbortSignal,
  ): Promise<NativeImportPage> {
    throw new AgentConversationDataError('invalid-response');
  }

  async importNativeHistory(
    _provider: Provider,
    _sourceIds: readonly string[],
    _projectId: string,
    _signal?: AbortSignal,
  ): Promise<NativeImportOutcome[]> {
    throw new AgentConversationDataError('invalid-response');
  }

  async listResources(conversationId: string, before = 0, signal?: AbortSignal) {
    if (this.cloudDeps) {
      return listCloudResources();
    }
    const client = await this.client();
    const { entries, nextBefore, incomplete } = required(
      await client.listResources(
        {
          conversationId,
          beforeSeq: BigInt(before),
          limit: 30,
        },
        { signal },
      ),
    );
    return {
      entries: entries.map<ConversationResource>(({ file, attachment, change, seq, turnId }) => {
        const position = { seq: sequence(seq), turnId };
        if (file) {
          return { ...position, kind: 'file', file: mapFile(file) };
        }
        if (attachment) {
          return { ...position, kind: 'attachment', attachment: mapAttachment(attachment) };
        }
        const data = required(change);
        return {
          ...position,
          kind: 'change',
          change: {
            index: data.index,
            path: data.path,
            movePath: data.movePath || undefined,
            kind: parse(fileEditKind, data.kind),
            hasDiff: data.hasDiff,
            evidence: data.evidence || undefined,
            status: parse(itemStatus, data.status),
          },
        };
      }),
      nextBefore: sequence(nextBefore) || undefined,
      incomplete,
    };
  }

  async readChange(conversationId: string, seq: number, index: number, signal?: AbortSignal) {
    const client = await this.client();
    const { path, movePath, kind, diff } = required(
      await client.readChange(
        {
          conversationId,
          itemId: String(seq),
          index,
        },
        { signal },
      ),
    );
    return {
      path,
      movePath: movePath || undefined,
      kind: parse(fileEditKind, kind),
      diff: diff || undefined,
    };
  }

  async updateConversation(
    conversationId: string,
    patch: { title?: string; archived?: boolean; pinned?: boolean },
  ) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return updateCloudConversation(cloud, conversationId, patch);
    }
    const client = await this.client();
    await client.updateConversation({ conversationId, ...patch });
  }

  async markCompletionRead(conversationId: string, shown: CompletionPosition): Promise<void> {
    if (this.cloudDeps) {
      return;
    }
    const client = await this.client();
    await client.markCompletionRead({
      conversationId,
      shown: { turnId: shown.turnId, seq: BigInt(shown.seq) },
    });
  }

  async updateSettings(conversationId: string, patch: Partial<Settings>) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return updateCloudSettings(cloud, conversationId, patch);
    }
    const client = await this.client();
    await client.updateSettings({ conversationId, patch });
  }

  async saveProviderPermission(
    provider: Provider,
    permissionMode: PermissionMode,
    conversationId?: string,
  ) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return saveCloudProviderPermission(cloud, provider, permissionMode, conversationId);
    }
    const client = await this.client();
    await client.saveProviderPermission({ provider, permissionMode, conversationId });
  }

  async setDirectory(_conversationId: string, _cwd: string) {
    throw new AgentConversationDataError('invalid-response');
  }

  async deleteConversation(conversationId: string) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return deleteCloudConversation(cloud, conversationId);
    }
    const client = await this.client();
    await client.deleteConversation({ conversationId });
  }

  async submit(conversationId: string, input: SubmitInput, clientRequestId?: string) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return submitCloudMessage(cloud, conversationId, input);
    }
    const client = await this.client();
    const { submission, queue, turn } = required(
      await client.submit({ conversationId, input: encodeInput(input), clientRequestId }),
    );
    return {
      submission: mapSubmission(submission),
      queue: mapQueue(queue),
      turn: turn && mapTurn(turn),
    };
  }

  async steer(conversationId: string, input: Pick<SubmitInput, 'text' | 'attachments'>) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return steerCloudConversation(cloud, conversationId, input);
    }
    const client = await this.client();
    return {
      message: mapMessage(
        required(await client.steer({ conversationId, input: encodeInput(input) })).message,
      ),
    };
  }

  async interruptTurn(conversationId: string, turnId: string) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return interruptCloudTurn(cloud, conversationId);
    }
    const client = await this.client();
    await client.interruptTurn({ conversationId, turnId });
  }

  async answerInteraction(conversationId: string, interactionId: string, answer: Answer) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return answerCloudInteraction(cloud, conversationId, interactionId, answer);
    }
    const client = await this.client();
    await client.answerInteraction({
      conversationId,
      interactionId,
      status: answer.status,
      answer: encodeAnswer(answer),
    });
  }

  async updateQueue(conversationId: string, action: QueueAction, revision: number) {
    const cloud = this.cloudDeps;
    if (cloud) {
      return updateCloudQueue(cloud, conversationId, action);
    }
    const client = await this.client();
    return mapQueue(
      required(
        await client.updateQueue({
          conversationId,
          revision: BigInt(revision),
          action: action.type,
          submissionId: 'submissionId' in action ? action.submissionId : '',
          submissionIds: action.type === 'reorder' ? [...action.submissionIds] : [],
          expectedTurnId: action.type === 'send_now' ? action.expectedTurnId : undefined,
          input: action.type === 'replace' ? encodeInput(action.input) : undefined,
        }),
      ).queue,
    );
  }

  subscribeConversations(receive: (push: ListPush) => void): IDaemonSubscription {
    const cloud = this.cloudDeps;
    if (cloud) {
      return subscribeCloudConversations(cloud, receive);
    }
    return this.stream.subscribe('conversations', ({ payload }) => {
      receive(readPush(() => parse(listPush, decodeJson(payload))));
    });
  }

  subscribeConversation(
    conversationId: string,
    receive: (push: ConversationPush) => void,
  ): IDaemonSubscription {
    const cloud = this.cloudDeps;
    if (cloud) {
      return subscribeCloudConversation(cloud, conversationId, receive);
    }
    return this.stream.subscribe(`conversation/${conversationId}`, ({ payload }) => {
      receive(readPush(() => parse(conversationPush, decodeJson(payload))));
    });
  }
}

function readPush<T>(decode: () => T): T | { type: 'invalid'; error: AgentConversationDataError } {
  try {
    return decode();
  } catch (cause) {
    const error =
      cause instanceof AgentConversationDataError
        ? cause
        : new AgentConversationDataError('invalid-response', { cause });
    return { type: 'invalid', error };
  }
}
