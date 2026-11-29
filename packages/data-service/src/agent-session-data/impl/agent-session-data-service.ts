import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonStreamService, IDaemonTransportService } from '@batonai/infra';
import { AgentSessionService } from '@batonai/proto/daemon/v1/agent-session';
import { encodeAnswer, mapMessage, mapTurn } from '../../common/agent-event-mapper';
import { decodeJson, parse, required, sequence } from '../../common/daemon-response';
import { encodeItem, mapQueue, mapSubmission } from '../../common/session-input-mapper';
import type { Answer, QueueAction, Settings, SubmitItem } from '../../common/session-types';
import {
  AgentSessionDataError,
  type AgentSessionListPush,
  type AgentSessionPush,
  type IAgentSessionDataService,
} from '../agent-session-data.interface';
import {
  mapSession,
  mapSessionEvent,
  mapSessionTurn,
  readAgentSession,
} from './agent-session-data-mapper';
import { sessionListPushSchema, sessionPushSchema } from './agent-session-data-schema';

export class AgentSessionDataService extends Disposable implements IAgentSessionDataService {
  static readonly deps = [IDaemonTransportService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(
    private readonly transport: IDaemonTransportService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }
  private client() {
    return this.transport.createClient(AgentSessionService);
  }
  async createSession(agentId: string, cwd: string) {
    const data = await (await this.client()).createSession({ agentId, cwd });
    return readAgentSession(() => mapSession(required(data).session));
  }
  async listSessions(agentId: string, archived: boolean, afterListSeq = 0, signal?: AbortSignal) {
    const data = await (await this.client()).listSessions(
      { agentId, archived, afterListSeq: BigInt(afterListSeq) },
      { signal },
    );
    return readAgentSession(() => ({
      sessions: required(data).sessions.map(mapSession),
      listSeq: sequence(required(data).listSeq),
    }));
  }
  async getSession(agentId: string, agentSessionId: string, signal?: AbortSignal) {
    const data = await (await this.client()).getSession({ agentId, agentSessionId }, { signal });
    return readAgentSession(() => mapSession(required(data).session));
  }
  async getSnapshot(
    agentId: string,
    agentSessionId: string,
    turnLimit: number,
    signal?: AbortSignal,
  ) {
    const data = await (await this.client()).getSession(
      { agentId, agentSessionId, turnLimit },
      { signal },
    );
    return readAgentSession(() => {
      const value = required(data);
      return {
        session: mapSession(value.session),
        turns: value.turns.map(mapSessionTurn),
        hasOlderTurns: value.hasOlderTurns,
        lastSeq: sequence(value.lastSeq),
        queue: mapQueue(value.queue),
        submissions: value.submissions.map(mapSubmission),
      };
    });
  }
  async listTurns(
    agentId: string,
    agentSessionId: string,
    beforeIndex: number,
    limit: number,
    signal?: AbortSignal,
  ) {
    const data = await (await this.client()).listSessionTurns(
      { agentId, agentSessionId, beforeIndex: BigInt(beforeIndex), limit },
      { signal },
    );
    return readAgentSession(() => ({
      turns: required(data).turns.map(mapSessionTurn),
      hasOlderTurns: required(data).hasOlderTurns,
    }));
  }
  async listEvents(
    agentId: string,
    agentSessionId: string,
    afterSeq: number,
    limit: number,
    signal?: AbortSignal,
  ) {
    const data = await (await this.client()).listSessionEvents(
      { agentId, agentSessionId, afterSeq: BigInt(afterSeq), limit },
      { signal },
    );
    return readAgentSession(() => ({
      events: required(data).events.map(mapSessionEvent),
      lastSeq: sequence(required(data).lastSeq),
    }));
  }
  async getQueue(agentId: string, agentSessionId: string, signal?: AbortSignal) {
    const data = await (await this.client()).getQueue({ agentId, agentSessionId }, { signal });
    return readAgentSession(() => ({
      queue: mapQueue(required(data).queue),
      submissions: required(data).submissions.map(mapSubmission),
    }));
  }
  async submit(
    agentId: string,
    agentSessionId: string,
    item: SubmitItem,
    clientRequestId?: string,
  ) {
    const data = await (await this.client()).submit({
      agentId,
      agentSessionId,
      item: encodeItem(item),
      clientRequestId,
    });
    return readAgentSession(() => {
      const value = required(data);
      return {
        submission: mapSubmission(value.submission),
        queue: mapQueue(value.queue),
        turn: value.turn && mapTurn(value.turn),
      };
    });
  }
  async steerCurrent(
    agentId: string,
    agentSessionId: string,
    item: Pick<SubmitItem, 'text' | 'files' | 'paths'>,
  ) {
    const session = await this.getSession(agentId, agentSessionId);
    return this.steer(agentId, agentSessionId, session.activeTurnId ?? '', item);
  }
  async steer(
    agentId: string,
    agentSessionId: string,
    turnId: string,
    item: Pick<SubmitItem, 'text' | 'files' | 'paths'>,
  ) {
    const data = await (await this.client()).steerSession({
      agentId,
      agentSessionId,
      turnId,
      input: { text: item.text, fileIds: item.files.map((file) => file.fileId), paths: item.paths },
    });
    return readAgentSession(() => ({ message: mapMessage(required(data).message) }));
  }
  async interruptTurn(agentId: string, agentSessionId: string, turnId: string) {
    await (await this.client()).interrupt({ agentId, agentSessionId, turnId });
  }
  async answerInteraction(
    agentId: string,
    agentSessionId: string,
    interactionId: string,
    answer: Answer,
  ) {
    await (await this.client()).answerSessionInteraction({
      agentId,
      agentSessionId,
      interactionId,
      status: answer.status,
      answer: encodeAnswer(answer),
    });
  }
  async updateQueue(
    agentId: string,
    agentSessionId: string,
    action: QueueAction,
    revision: number,
  ) {
    const data = await (await this.client()).updateQueue({
      agentId,
      agentSessionId,
      revision: BigInt(revision),
      action: action.type,
      submissionId: 'submissionId' in action ? action.submissionId : '',
      submissionIds: action.type === 'reorder' ? [...action.submissionIds] : [],
      expectedTurnId: action.type === 'send_now' ? action.expectedTurnId : undefined,
      item: action.type === 'replace' ? encodeItem(action.item) : undefined,
    });
    return readAgentSession(() => mapQueue(required(data).queue));
  }
  async updateSession(
    agentId: string,
    agentSessionId: string,
    patch: { title?: string; archived?: boolean },
  ) {
    const data = await (await this.client()).updateSession({ agentId, agentSessionId, ...patch });
    return readAgentSession(() => mapSession(required(data).session));
  }
  async updateSettings(agentId: string, agentSessionId: string, settings: Partial<Settings>) {
    const data = await (await this.client()).updateSessionSettings({
      agentId,
      agentSessionId,
      settings,
    });
    return readAgentSession(() => mapSession(required(data).session));
  }
  async setDirectory(agentId: string, agentSessionId: string, cwd: string) {
    const data = await (await this.client()).setSessionDirectory({ agentId, agentSessionId, cwd });
    return readAgentSession(() => mapSession(required(data).session));
  }
  async deleteSession(agentId: string, agentSessionId: string) {
    await (await this.client()).deleteSession({ agentId, agentSessionId });
  }
  subscribeSessions(receive: (push: AgentSessionListPush) => void) {
    return this.stream.subscribe('agent-sessions', ({ payload }) => {
      receive(readPush(() => parse(sessionListPushSchema, decodeJson(payload))));
    });
  }
  subscribeSession(agentSessionId: string, receive: (push: AgentSessionPush) => void) {
    return this.stream.subscribe(`agent-session:${agentSessionId}`, ({ payload }) => {
      receive(readPush(() => parse(sessionPushSchema, decodeJson(payload))));
    });
  }
}
function readPush<T>(decode: () => T): T | { type: 'invalid'; error: AgentSessionDataError } {
  try {
    return readAgentSession(decode);
  } catch (cause) {
    return {
      type: 'invalid',
      error: cause instanceof AgentSessionDataError ? cause : new AgentSessionDataError({ cause }),
    };
  }
}
