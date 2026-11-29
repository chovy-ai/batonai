import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDaemonSubscription } from '@batonai/infra';
import type { AgentProvider } from '../agent-data/agent-data.interface';
import type {
  Answer,
  ConversationEvent,
  EventPage,
  Message,
  Queue,
  QueueAction,
  Settings,
  Submission,
  SubmitItem,
  Turn,
  TurnContent,
  TurnPage,
} from '../common/session-types';

export interface AgentSession {
  readonly agentSessionId: string;
  readonly agentId: string;
  readonly title: string;
  readonly archived: boolean;
  readonly lastMessagePreview: string;
  readonly listSeq: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly provider: AgentProvider;
  readonly cwd: string;
  readonly settings: Settings;
  readonly activeTurnId?: string;
  readonly lastSeq: number;
  readonly pendingInteractions: number;
  readonly source: 'chat' | 'delegation' | 'im';
}
/** Session history, queue and cursor read in one daemon transaction. */
export interface AgentSessionSnapshot {
  readonly session: AgentSession;
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly lastSeq: number;
  readonly queue: Queue;
  readonly submissions: readonly Submission[];
}
export interface AgentSessionListSnapshot {
  readonly sessions: AgentSession[];
  readonly listSeq: number;
}
export class AgentSessionDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid agent session response', options);
  }
}
type InvalidPush = { type: 'invalid'; error: AgentSessionDataError };
export type AgentSessionListPush =
  | { type: 'agent_sessions.updated'; sessions: AgentSession[]; listSeq: number }
  | { type: 'agent_session.deleted'; agentId: string; agentSessionId: string; listSeq: number }
  | InvalidPush;
export type AgentSessionPush =
  | {
      type: 'agent_session.events';
      agentSessionId: string;
      fromSeq?: number;
      toSeq: number;
      events?: ConversationEvent[];
    }
  | InvalidPush;
/** Reads and changes agent-owned sessions without caching. Concurrent calls are independent; transport errors propagate and malformed payloads reject with AgentSessionDataError. */
export interface IAgentSessionDataService extends BrandedService {
  createSession(agentId: string, cwd: string): Promise<AgentSession>;
  listSessions(
    agentId: string,
    archived: boolean,
    afterListSeq?: number,
    signal?: AbortSignal,
  ): Promise<AgentSessionListSnapshot>;
  getSession(agentId: string, agentSessionId: string, signal?: AbortSignal): Promise<AgentSession>;
  getSnapshot(
    agentId: string,
    agentSessionId: string,
    turnLimit: number,
    signal?: AbortSignal,
  ): Promise<AgentSessionSnapshot>;
  listTurns(
    agentId: string,
    agentSessionId: string,
    beforeIndex: number,
    limit: number,
    signal?: AbortSignal,
  ): Promise<TurnPage>;
  listEvents(
    agentId: string,
    agentSessionId: string,
    afterSeq: number,
    limit: number,
    signal?: AbortSignal,
  ): Promise<EventPage>;
  getQueue(
    agentId: string,
    agentSessionId: string,
    signal?: AbortSignal,
  ): Promise<{ queue: Queue; submissions: Submission[] }>;
  submit(
    agentId: string,
    agentSessionId: string,
    item: SubmitItem,
    clientRequestId?: string,
  ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
  /** Resolves the current turn immediately before steering; the daemon rejects a stale turn. */
  steerCurrent(
    agentId: string,
    agentSessionId: string,
    item: Pick<SubmitItem, 'text' | 'files' | 'paths'>,
  ): Promise<{ message: Message }>;
  steer(
    agentId: string,
    agentSessionId: string,
    turnId: string,
    item: Pick<SubmitItem, 'text' | 'files' | 'paths'>,
  ): Promise<{ message: Message }>;
  interruptTurn(agentId: string, agentSessionId: string, turnId: string): Promise<void>;
  answerInteraction(
    agentId: string,
    agentSessionId: string,
    interactionId: string,
    answer: Answer,
  ): Promise<void>;
  updateQueue(
    agentId: string,
    agentSessionId: string,
    action: QueueAction,
    revision: number,
  ): Promise<Queue>;
  updateSession(
    agentId: string,
    agentSessionId: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<AgentSession>;
  updateSettings(
    agentId: string,
    agentSessionId: string,
    settings: Partial<Settings>,
  ): Promise<AgentSession>;
  setDirectory(agentId: string, agentSessionId: string, cwd: string): Promise<AgentSession>;
  deleteSession(agentId: string, agentSessionId: string): Promise<void>;
  subscribeSessions(receive: (push: AgentSessionListPush) => void): IDaemonSubscription;
  subscribeSession(
    agentSessionId: string,
    receive: (push: AgentSessionPush) => void,
  ): IDaemonSubscription;
}
export const IAgentSessionDataService =
  createServiceId<IAgentSessionDataService>()('agentSessionDataService');
