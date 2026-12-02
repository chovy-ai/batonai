import type {
  AgentSessionSnapshot,
  IAgentSessionDataService,
  ISessionDraftDataService,
} from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { ISessionSource } from '@batonai/session-base';
import { agentError } from './agent-error';

const definitiveRejections = new Set<number>([
  StatusCode.invalidArgument,
  StatusCode.unauthenticated,
  StatusCode.forbidden,
  StatusCode.methodNotFound,
  StatusCode.agentNotFound,
  StatusCode.agentArchived,
  StatusCode.agentSessionNotFound,
  StatusCode.agentQueueFull,
  StatusCode.invalidSubmitItem,
]);

export function isDefinitiveSessionRejection(error: unknown): boolean {
  return error instanceof DaemonRequestError && definitiveRejections.has(error.code);
}

export function agentSessionSource(
  agentId: string,
  id: string,
  data: IAgentSessionDataService,
  drafts?: ISessionDraftDataService,
): ISessionSource<AgentSessionSnapshot> {
  const draftKey = `agent-session:${id}`;
  return {
    load: (limit, signal) => data.getSnapshot(agentId, id, limit, signal),
    listTurns: (before, limit, signal) => data.listTurns(agentId, id, before, limit, signal),
    listEvents: (after, limit, signal) => data.listEvents(agentId, id, after, limit, signal),
    subscribe: (receive) => data.subscribeSession(id, receive),
    answerInteraction: (interactionId, answer) =>
      data.answerInteraction(agentId, id, interactionId, answer),
    describeError: agentError,
    supportsSteer: ({ session }) =>
      session.provider === 'codex' ||
      session.provider === 'claude' ||
      session.provider === 'scripted',
    sending: {
      isDefinitiveRejection: isDefinitiveSessionRejection,
      submit: (item, requestId) => data.submit(agentId, id, item, requestId),
      steer: (item) => data.steerCurrent(agentId, id, item),
      readOutbox: drafts && (() => drafts.readOutbox(draftKey)),
      writeOutbox:
        drafts &&
        ((pending, consumeEditor) => drafts.writeOutbox(draftKey, pending, consumeEditor)),
    },
    interrupting: { interruptTurn: (turnId) => data.interruptTurn(agentId, id, turnId) },
    queue: {
      getQueue: (signal) => data.getQueue(agentId, id, signal),
      updateQueue: (action, revision) => data.updateQueue(agentId, id, action, revision),
    },
  };
}
