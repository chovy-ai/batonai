import type {
  ConversationSnapshot,
  IAgentConversationDataService,
  IConversationDraftDataService,
} from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import type { ISessionSource } from '@batonai/session-base';
import {
  describeError,
  isDefinitiveRejection,
  queueErrorMessage,
  toolErrorMessage,
  turnErrorMessage,
} from '../../common/conversation-error';
export function conversationSessionSource(
  id: string,
  data: IAgentConversationDataService,
  drafts: IConversationDraftDataService,
): ISessionSource<ConversationSnapshot> {
  return {
    feedback: {
      turnError: turnErrorMessage,
      toolError: toolErrorMessage,
      queueError: queueErrorMessage,
    },
    load: (limit, signal) => data.getConversation(id, limit, signal),
    listTurns: (before, limit, signal) => data.listTurns(id, before, limit, signal),
    listEvents: (after, limit, signal) => data.listEvents(id, after, limit, signal),
    subscribe: (receive) => data.subscribeConversation(id, receive),
    answerInteraction: (interactionId, answer) => data.answerInteraction(id, interactionId, answer),
    describeError: (error) => {
      const value = describeError(error);
      return value.code === StatusCode.conversationNotFound ? { ...value, gone: true } : value;
    },
    supportsSteer: ({ conversation }) =>
      conversation.provider === 'codex' || conversation.provider === 'claude',
    sending: {
      isDefinitiveRejection,
      submit: (item, key) => data.submit(id, item, key),
      steer: (input) => data.steer(id, input),
      readOutbox: () => drafts.readOutbox(id),
      writeOutbox: (entries, consumeEditor) => drafts.writeOutbox(id, entries, consumeEditor),
    },
    interrupting: { interruptTurn: (turnId) => data.interruptTurn(id, turnId) },
    queue: {
      getQueue: (signal) => data.getQueue(id, signal),
      updateQueue: (action, revision) => data.updateQueue(id, action, revision),
    },
    navigation: { getTurnNavigation: (query, signal) => data.getTurnNavigation(id, query, signal) },
  };
}
