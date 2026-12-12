import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { AgentError, AgentNotice } from '../agent.interface';
import { agentCoreMessages } from './i18n';

const messageKeys: Readonly<Partial<Record<number, (typeof agentCoreMessages.keys)[number]>>> = {
  [StatusCode.agentNotFound]: 'errorAgentNotFound',
  [StatusCode.agentArchived]: 'errorAgentArchived',
  [StatusCode.agentNameUsed]: 'errorAgentNameUsed',
  [StatusCode.skillNotFound]: 'errorSkillNotFound',
  [StatusCode.skillNameUsed]: 'errorSkillNameUsed',
  [StatusCode.invalidSkillName]: 'errorInvalidSkillName',
  [StatusCode.invalidSkillPath]: 'errorInvalidSkillPath',
  [StatusCode.invalidAgentLaunch]: 'errorInvalidAgentLaunch',
  [StatusCode.invalidAgentName]: 'errorInvalidAgentName',
  [StatusCode.invalidAgentAvatar]: 'errorInvalidAgentAvatar',
  [StatusCode.agentSkillNotFound]: 'errorAgentSkillNotFound',
  [StatusCode.memoryNotFound]: 'errorMemoryNotFound',
  [StatusCode.memoryExists]: 'errorMemoryExists',
  [StatusCode.memoryConflict]: 'errorMemoryConflict',
  [StatusCode.memoryTooLarge]: 'errorMemoryTooLarge',
  [StatusCode.invalidMemoryPath]: 'errorInvalidMemoryPath',
  [StatusCode.invalidMemory]: 'errorInvalidMemory',
  [StatusCode.agentSessionNotFound]: 'errorAgentSessionNotFound',
  [StatusCode.agentSessionDirectoryLocked]: 'errorAgentSessionDirectoryLocked',
  [StatusCode.invalidMemoryToken]: 'errorInvalidMemoryToken',
  [StatusCode.agentSessionInteractionNotPending]: 'errorInteractionNotPending',
  [StatusCode.agentSessionInvalidInteractionAnswer]: 'errorInvalidInteractionAnswer',
  [StatusCode.invalidConversationStarter]: 'errorInvalidConversationStarter',
  [StatusCode.invalidAgentDescription]: 'errorInvalidAgentDescription',
  [StatusCode.agentChildSessionProtected]: 'errorAgentChildSessionProtected',
  [StatusCode.agentSessionBusy]: 'errorAgentSessionBusy',
};

function statusMessage(code: number): string | undefined {
  const key = messageKeys[code];
  return key ? agentCoreMessages.t(key) : undefined;
}

export class AgentInputError extends Error {}

export function agentError(cause: unknown): AgentError {
  if (cause instanceof AgentInputError) {
    return { message: cause.message };
  }
  if (cause instanceof DaemonRequestError) {
    const { code, traceId } = cause;
    const message =
      statusMessage(code) ??
      (traceId
        ? agentCoreMessages.t('errorOperationFailedWithTrace', { traceId })
        : agentCoreMessages.t('errorOperationFailed'));
    return { code, traceId: traceId || undefined, message };
  }
  return { message: agentCoreMessages.t('errorOperationFailed') };
}

export function agentFailure(code: number): DaemonRequestError {
  return new DaemonRequestError(
    code,
    statusMessage(code) ?? agentCoreMessages.t('errorOperationFailed'),
  );
}

export type ReportError = (notice: AgentNotice) => void;
