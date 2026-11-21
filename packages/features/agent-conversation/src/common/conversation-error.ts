import { DaemonRequestError } from '@batonai/infra';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';

export function describeError(error: unknown): ConversationError {
  if (error instanceof DaemonRequestError) {
    return { code: error.code, message: error.message, traceId: error.traceId };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}
