import type { Turn } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';

const messages = new Map<number, string>([
  [StatusCode.unavailable, '无法连接本地服务。检查它是否已启动，然后重试。'],
  [StatusCode.conversationNotFound, '找不到这段对话。请刷新对话列表。'],
  [StatusCode.conversationArchived, '对话已归档。请恢复后重试。'],
  [StatusCode.invalidSubmitItem, '消息内容无效。请检查后重试。'],
  [StatusCode.queueFull, '消息队列已满。请移除一条排队的消息后重试。'],
  [StatusCode.queueRevisionMismatch, '消息队列已更新。请确认当前队列后重试。'],
  [StatusCode.submissionNotQueued, '这条消息已离开队列。请查看当前对话。'],
  [StatusCode.interactionNotPending, '该交互已结束。请查看当前对话。'],
  [StatusCode.agentContextExhausted, '对话超出了模型的上下文限制。请在新对话中重试。'],
  [StatusCode.agentAuth, 'Provider 登录失败。请重新登录后重试。'],
  [StatusCode.agentRateLimit, '已达到 Provider 的请求限制。请稍后重试。'],
  [StatusCode.agentTransport, '与 Provider 的连接中断。请重试。'],
  [StatusCode.agentInvalidPermission, 'Provider 不支持当前权限设置。请调整权限后重试。'],
  [StatusCode.agentTurnLimit, '同时运行的回合已达上限。请稍后重试。'],
  [StatusCode.agentDaemonRestarted, '本地服务已重启。请重试。'],
  [StatusCode.agentSessionBusy, '智能体正在运行。请稍后重试。'],
]);

export function describeError(error: unknown): ConversationError {
  if (error instanceof DaemonRequestError) {
    return {
      code: error.code,
      message: messages.get(error.code) ?? '无法完成请求。请重试。',
      traceId: error.traceId,
    };
  }
  return { message: error instanceof Error ? error.message : String(error) };
}

export function turnErrorMessage({ status, reason }: Turn): string | undefined {
  const code = reason?.code;
  if (status === 'interrupted' && code === StatusCode.agentDaemonRestarted) {
    return messages.get(code);
  }
  if (status === 'failed') {
    return (code === undefined ? undefined : messages.get(code)) ?? '无法完成这次运行。请重试。';
  }
  return undefined;
}

export function queueErrorMessage(code: number): string {
  switch (code) {
    case StatusCode.queuePaused:
      return '上一个回合未完成。恢复队列后可继续发送消息。';
    case StatusCode.agentDaemonRestarted:
      return '本地服务已重启。恢复队列后可继续发送消息。';
    default:
      return messages.get(code) ?? '无法发送排队的消息。请恢复队列后重试。';
  }
}

export function toolErrorMessage(code: number): string {
  return messages.get(code) ?? '无法完成这次工具调用。请重试。';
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
