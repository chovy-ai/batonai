import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';

export function describeError(error: unknown): ConversationError {
  if (error instanceof DaemonRequestError) {
    return { code: error.code, message: error.message, traceId: error.traceId };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}

const definitiveRejections = new Set<number>([
  StatusCode.invalidArgument,
  StatusCode.unauthenticated,
  StatusCode.forbidden,
  StatusCode.methodNotFound,
  StatusCode.conversationNotFound,
  StatusCode.conversationArchived,
  StatusCode.invalidSubmitItem,
  StatusCode.queueFull,
  StatusCode.agentInvalidPermission,
  StatusCode.unsupportedAgentProvider,
]);

export function isDefinitiveRejection(error: unknown): boolean {
  return error instanceof DaemonRequestError && definitiveRejections.has(error.code);
}
