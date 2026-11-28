import { Disposable } from '@batonai/bedrock/dispose';
import {
  IDaemonStreamService,
  type IDaemonSubscription,
  IDaemonTransportService,
} from '@batonai/infra';
import { AgentConversationService } from '@batonai/proto/daemon/v1/agent-conversation';
import { timestampDate } from '@bufbuild/protobuf/wkt';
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
  type ConversationPush,
  type ConversationResource,
  type ConversationSummary,
  type ConversationUsage,
  type CreateSideConversationInput,
  type ForkConversationInput,
  type IAgentConversationDataService,
  type ListPush,
  type NativeImportOutcome,
  type PermissionMode,
  type Provider,
  type QueueAction,
  type Settings,
  type SubmitItem,
  type TurnNavigationQuery,
  type WorkspaceLookupResult,
  type WorkspacePreview,
  type WorkspacePreviewGrant,
} from '../agent-conversation-data.interface';
import {
  encodeAnswer,
  encodeItem,
  mapEvent,
  mapMessage,
  mapNativeHistory,
  mapProject,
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
  importStatus,
  itemStatus,
  listPush,
  pathKind,
  permissionSchema,
  workspaceLookupProblem,
} from './agent-conversation-schema';

export class AgentConversationDataService
  extends Disposable
  implements IAgentConversationDataService
{
  static readonly deps = [IDaemonTransportService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(
    private readonly transport: IDaemonTransportService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }

  private client() {
    return this.transport.createClient(AgentConversationService);
  }

  async readUsage(
    provider: Provider,
    conversationId: string,
    force: boolean,
  ): Promise<ConversationUsage> {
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
    const client = await this.client();
    await client.stopBackgroundTasks({ conversationId });
  }

  async listConversations(afterListSeq = 0, signal?: AbortSignal) {
    const client = await this.client();
    const { listSeq, conversations, projects, providerPermissions } = required(
      await client.listConversations({ afterListSeq: BigInt(afterListSeq) }, { signal }),
    );
    return {
      listSeq: sequence(listSeq),
      conversations: conversations.map(mapSummary),
      projects: projects.map(mapProject),
      providerPermissions: Object.fromEntries(
        providerPermissions.map(({ provider, permissionMode }) => [
          parse(providerSchema, provider),
          parse(permissionSchema, permissionMode),
        ]),
      ),
    };
  }

  async addFolderProject(path: string) {
    const client = await this.client();
    return mapProject(required(await client.addFolderProject({ path })).project);
  }

  async getConversation(conversationId: string, turnLimit: number, signal?: AbortSignal) {
    const client = await this.client();
    return mapSnapshot(await client.getConversation({ conversationId, turnLimit }, { signal }));
  }

  async listTurns(
    conversationId: string,
    beforeIndex: number,
    limit: number,
    signal?: AbortSignal,
  ) {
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
    conversationId: string,
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ) {
    const client = await this.client();
    const folder = required(
      await client.listWorkspaceDirectory({ conversationId, path, grantId }, { signal }),
    );
    return {
      path: folder.path,
      truncated: folder.truncated,
      entries: folder.entries.map((entry) => ({
        name: entry.name,
        path: entry.path,
        kind: parse(pathKind, entry.kind),
      })),
    };
  }

  async readWorkspaceFile(
    conversationId: string,
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspacePreview> {
    const client = await this.client();
    const file = required(
      await client.readWorkspaceFile({ conversationId, path, grantId }, { signal }),
    );
    if (file.mimeType === 'application/pdf') {
      return {
        kind: 'pdf',
        path: file.path,
        document: new Blob([file.content.slice()], { type: file.mimeType }),
      };
    }
    if (file.mimeType.startsWith('image/')) {
      return {
        kind: 'image',
        path: file.path,
        image: new Blob([file.content.slice()], { type: file.mimeType }),
      };
    }
    return {
      kind: file.mimeType === 'text/html' ? 'html' : 'text',
      path: file.path,
      text: new TextDecoder().decode(file.content),
      truncated: file.truncated,
    };
  }

  async locateWorkspaceResource(
    conversationId: string,
    path: string,
    kind: WorkspacePreviewGrant['kind'],
    hints: readonly string[] = [],
    incomplete = false,
  ): Promise<WorkspaceLookupResult> {
    const client = await this.client();
    const result = required(
      await client.locateWorkspaceResource({
        conversationId,
        path,
        kind,
        hints: [...hints],
        incomplete,
      }),
    );
    if (result.location) {
      const { grantId, root, path } = result.location;
      return { location: { grantId, root, path, kind: parse(pathKind, result.location.kind) } };
    }
    return { problem: parse(workspaceLookupProblem, result.problem) };
  }

  async grantWorkspacePreview(
    conversationId: string,
    path: string,
    kind: WorkspacePreviewGrant['kind'],
  ): Promise<WorkspacePreviewGrant> {
    const client = await this.client();
    const grant = required(await client.grantWorkspacePreview({ conversationId, path, kind }));
    return {
      grantId: grant.grantId,
      root: grant.root,
      path: grant.path,
      kind: parse(pathKind, grant.kind),
    };
  }

  async listEvents(conversationId: string, afterSeq: number, limit: number, signal?: AbortSignal) {
    const client = await this.client();
    const { events, lastSeq } = required(
      await client.listEvents({ conversationId, afterSeq: BigInt(afterSeq), limit }, { signal }),
    );
    return { events: events.map(mapEvent), lastSeq: sequence(lastSeq) };
  }

  async getQueue(conversationId: string, signal?: AbortSignal) {
    const client = await this.client();
    const { queue, submissions } = required(await client.getQueue({ conversationId }, { signal }));
    return { queue: mapQueue(queue), submissions: submissions.map(mapSubmission) };
  }

  async createConversation(input: {
    provider: Provider;
    cwd: string;
    settings: Partial<Settings>;
    clientRequestId?: string;
  }) {
    const client = await this.client();
    return mapSummary(required(await client.createConversation(input)).conversation);
  }

  async createSideConversation(input: CreateSideConversationInput): Promise<ConversationSummary> {
    const client = await this.client();
    const { queueTransfer, ...source } = input;
    return mapSummary(
      required(
        await client.createSideConversation({
          ...source,
          queueTransfer: queueTransfer && {
            submissionId: queueTransfer.submissionId,
            queueRevision: BigInt(queueTransfer.queueRevision),
          },
        }),
      ).conversation,
    );
  }

  async forkConversation(input: ForkConversationInput): Promise<ConversationSummary> {
    const client = await this.client();
    return mapSummary(required(await client.forkConversation(input)).conversation);
  }

  async compactConversation(conversationId: string, clientRequestId: string): Promise<string> {
    const client = await this.client();
    return required(await client.compactConversation({ conversationId, clientRequestId })).turnId;
  }

  async listNativeHistory(provider: Provider, cursor = '', signal?: AbortSignal) {
    const client = await this.client();
    const page = required(await client.listNativeHistory({ provider, cursor }, { signal }));
    return {
      candidates: page.candidates.map(mapNativeHistory),
      nextCursor: page.nextCursor || undefined,
    };
  }

  async importNativeHistory(
    provider: Provider,
    sourceIds: readonly string[],
    projectId: string,
    signal?: AbortSignal,
  ) {
    const client = await this.client();
    const page = required(
      await client.importNativeHistory(
        { provider, sourceIds: [...sourceIds], projectId },
        { signal },
      ),
    );
    return page.outcomes.map<NativeImportOutcome>((out) => ({
      sourceId: out.sourceId,
      status: parse(importStatus, out.status),
      conversationId: out.conversationId || undefined,
      message: out.message,
    }));
  }

  async listResources(conversationId: string, before = 0, signal?: AbortSignal) {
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
      entries: entries.map<ConversationResource>(({ file, change, seq, turnId }) => {
        const position = { seq: sequence(seq), turnId };
        if (file) {
          return { ...position, kind: 'file', file: mapFile(file) };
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
          seq: BigInt(seq),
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
    const client = await this.client();
    await client.updateConversation({ conversationId, ...patch });
  }

  async markCompletionRead(conversationId: string, shown: CompletionPosition): Promise<void> {
    const client = await this.client();
    await client.markCompletionRead({
      conversationId,
      shown: { turnId: shown.turnId, seq: BigInt(shown.seq) },
    });
  }

  async updateSettings(conversationId: string, patch: Partial<Settings>) {
    const client = await this.client();
    await client.updateSettings({ conversationId, patch });
  }

  async saveProviderPermission(
    provider: Provider,
    permissionMode: PermissionMode,
    conversationId?: string,
  ) {
    const client = await this.client();
    await client.saveProviderPermission({ provider, permissionMode, conversationId });
  }

  async setDirectory(conversationId: string, cwd: string) {
    const client = await this.client();
    await client.setDirectory({ conversationId, cwd });
  }

  async deleteConversation(conversationId: string) {
    const client = await this.client();
    await client.deleteConversation({ conversationId });
  }

  async submit(conversationId: string, item: SubmitItem, clientRequestId?: string) {
    const client = await this.client();
    const { submission, queue, turn } = required(
      await client.submit({ conversationId, item: encodeItem(item), clientRequestId }),
    );
    return {
      submission: mapSubmission(submission),
      queue: mapQueue(queue),
      turn: turn && mapTurn(turn),
    };
  }

  async steer(conversationId: string, item: Pick<SubmitItem, 'text' | 'files' | 'paths'>) {
    const client = await this.client();
    return {
      message: mapMessage(
        required(await client.steer({ conversationId, item: encodeItem(item) })).message,
      ),
    };
  }

  async interruptTurn(conversationId: string, turnId: string) {
    const client = await this.client();
    await client.interruptTurn({ conversationId, turnId });
  }

  async answerInteraction(conversationId: string, interactionId: string, answer: Answer) {
    const client = await this.client();
    await client.answerInteraction({
      conversationId,
      interactionId,
      status: answer.status,
      answer: encodeAnswer(answer),
    });
  }

  async updateQueue(conversationId: string, action: QueueAction, revision: number) {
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
          item: action.type === 'replace' ? encodeItem(action.item) : undefined,
        }),
      ).queue,
    );
  }

  subscribeConversations(receive: (push: ListPush) => void): IDaemonSubscription {
    return this.stream.subscribe('conversations', ({ payload }) => {
      receive(readPush(() => parse(listPush, decodeJson(payload))));
    });
  }

  subscribeConversation(
    conversationId: string,
    receive: (push: ConversationPush) => void,
  ): IDaemonSubscription {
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
