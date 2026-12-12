import type { Turn } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';
import { conversationCoreMessages } from './i18n';

const messageKeys = new Map<number, (typeof conversationCoreMessages.keys)[number]>([
  [StatusCode.unavailable, 'errorUnavailable'],
  [StatusCode.conversationNotFound, 'errorConversationNotFound'],
  [StatusCode.conversationArchived, 'errorConversationArchived'],
  [StatusCode.invalidSubmitItem, 'errorInvalidSubmitItem'],
  [StatusCode.agentQueueFull, 'errorQueueFull'],
  [StatusCode.agentQueueRevisionMismatch, 'errorQueueRevisionMismatch'],
  [StatusCode.agentSubmissionNotQueued, 'errorSubmissionNotQueued'],
  [StatusCode.interactionNotPending, 'errorInteractionNotPending'],
  [StatusCode.agentContextExhausted, 'errorAgentContextExhausted'],
  [StatusCode.agentAuth, 'errorAgentAuth'],
  [StatusCode.agentRateLimit, 'errorAgentRateLimit'],
  [StatusCode.agentTransport, 'errorAgentTransport'],
  [StatusCode.agentInvalidPermission, 'errorAgentInvalidPermission'],
  [StatusCode.agentTurnLimit, 'errorAgentTurnLimit'],
  [StatusCode.agentDaemonRestarted, 'errorAgentDaemonRestarted'],
  [StatusCode.agentSessionBusy, 'errorAgentSessionBusy'],
]);

function statusMessage(code: number): string | undefined {
  const key = messageKeys.get(code);
  return key ? conversationCoreMessages.t(key) : undefined;
}

export function describeError(error: unknown): ConversationError {
  if (error instanceof DaemonRequestError) {
    return {
      code: error.code,
      message: statusMessage(error.code) ?? conversationCoreMessages.t('errorRequestFailed'),
      traceId: error.traceId,
    };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}

export function turnErrorMessage({ status, reason }: Turn): string | undefined {
  const code = reason?.code;
  if (status === 'interrupted' && code === StatusCode.agentDaemonRestarted) {
    return statusMessage(code);
  }
  if (status === 'failed') {
    return (
      (code === undefined ? undefined : statusMessage(code)) ??
      conversationCoreMessages.t('errorRunFailed')
    );
  }
  return undefined;
}

export function queueErrorMessage(code: number): string {
  switch (code) {
    case StatusCode.agentQueuePaused:
      return conversationCoreMessages.t('errorQueuePaused');
    case StatusCode.agentDaemonRestarted:
      return conversationCoreMessages.t('errorQueueDaemonRestarted');
    default:
      return statusMessage(code) ?? conversationCoreMessages.t('errorQueueSendFailed');
  }
}

export function toolErrorMessage(code: number): string {
  return statusMessage(code) ?? conversationCoreMessages.t('errorToolFailed');
}

const definitiveRejections = new Set<number>([
  StatusCode.invalidArgument,
  StatusCode.unauthenticated,
  StatusCode.forbidden,
  StatusCode.methodNotFound,
  StatusCode.conversationNotFound,
  StatusCode.conversationArchived,
  StatusCode.invalidSubmitItem,
  StatusCode.agentQueueFull,
  StatusCode.agentInvalidPermission,
  StatusCode.unsupportedAgentProvider,
]);

export function isDefinitiveRejection(error: unknown): boolean {
  return error instanceof DaemonRequestError && definitiveRejections.has(error.code);
}
