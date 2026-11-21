import { Disposable } from '@batonai/bedrock/dispose';
import {
  IDaemonStreamService,
  type IDaemonSubscription,
  IDaemonTransportService,
} from '@batonai/infra';
import { AgentConversationService } from '@batonai/proto/daemon/v1/agent-conversation';
import { decodeJson, parse, required, sequence } from '../../common/daemon-response';
import {
  AgentConversationDataError,
  type Answer,
  type ConversationPush,
  type IAgentConversationDataService,
  type ListPush,
  type Provider,
  type Settings,
  type SubmitItem,
} from '../agent-conversation-data.interface';
import {
  encodeAnswer,
  encodeItem,
  mapEvent,
  mapMessage,
  mapQueue,
  mapSnapshot,
  mapSubmission,
  mapSummary,
  mapTurn,
  mapTurnContent,
} from './agent-conversation-mapper';
import { conversationPush, listPush } from './agent-conversation-schema';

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

  async listConversations(afterListSeq = 0, signal?: AbortSignal) {
    const client = await this.client();
    const { listSeq, conversations } = required(
      await client.listConversations({ afterListSeq: BigInt(afterListSeq) }, { signal }),
    );
    return { listSeq: sequence(listSeq), conversations: conversations.map(mapSummary) };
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
  }) {
    const client = await this.client();
    return mapSummary(required(await client.createConversation(input)).conversation);
  }

  async updateConversation(conversationId: string, patch: { title?: string; archived?: boolean }) {
    const client = await this.client();
    await client.updateConversation({ conversationId, ...patch });
  }

  async updateSettings(conversationId: string, patch: Partial<Settings>) {
    const client = await this.client();
    await client.updateSettings({ conversationId, patch });
  }

  async setDirectory(conversationId: string, cwd: string) {
    const client = await this.client();
    await client.setDirectory({ conversationId, cwd });
  }

  async deleteConversation(conversationId: string) {
    const client = await this.client();
    await client.deleteConversation({ conversationId });
  }

  async submit(conversationId: string, item: SubmitItem) {
    const client = await this.client();
    const { submission, queue, turn } = required(
      await client.submit({ conversationId, item: encodeItem(item) }),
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

  async updateQueue(
    conversationId: string,
    action: { type: 'resume' } | { type: 'remove'; submissionId: string },
    revision: number,
  ) {
    const client = await this.client();
    return mapQueue(
      required(
        await client.updateQueue({
          conversationId,
          revision: BigInt(revision),
          action: action.type,
          submissionId: action.type === 'remove' ? action.submissionId : '',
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
