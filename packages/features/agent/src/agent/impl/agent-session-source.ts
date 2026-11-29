import type { IAgentSessionDataService } from '@batonai/data-service';
import type { ISessionSource } from '@batonai/session-base';
import { agentError } from './agent-error';
export function agentSessionSource(
  agentId: string,
  id: string,
  data: IAgentSessionDataService,
): ISessionSource {
  return {
    load: (limit, signal) => data.getSnapshot(agentId, id, limit, signal),
    listTurns: (before, limit, signal) => data.listTurns(agentId, id, before, limit, signal),
    listEvents: (after, limit, signal) => data.listEvents(agentId, id, after, limit, signal),
    subscribe: (receive) => data.subscribeSession(id, receive),
    answerInteraction: (interactionId, answer) =>
      data.answerInteraction(agentId, id, interactionId, answer),
    describeError: agentError,
    sending: {
      submit: (item, requestId) => data.submit(agentId, id, item, requestId),
      steer: (item) => data.steerCurrent(agentId, id, item),
    },
    interrupting: { interruptTurn: (turnId) => data.interruptTurn(agentId, id, turnId) },
    queue: {
      getQueue: (signal) => data.getQueue(agentId, id, signal),
      updateQueue: (action, revision) => data.updateQueue(agentId, id, action, revision),
    },
  };
}
