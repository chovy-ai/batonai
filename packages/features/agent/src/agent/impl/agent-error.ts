import { DaemonRequestError, StatusCode } from '@batonai/infra';
import type { AgentError, AgentNotice } from '../agent.interface';

const messages: Readonly<Partial<Record<number, string>>> = {
  [StatusCode.agentNotFound]: '找不到这个智能体',
  [StatusCode.agentArchived]: '该智能体已归档，不能修改',
  [StatusCode.agentNameUsed]: '智能体名称已被使用',
  [StatusCode.skillNotFound]: '找不到这个技能',
  [StatusCode.skillNameUsed]: '技能名称已被使用',
  [StatusCode.invalidSkillName]: '技能名称须为 1–64 个小写字母、数字或连字符',
  [StatusCode.invalidSkillPath]: '技能文件路径无效或重复',
  [StatusCode.invalidAgentLaunch]: '包含 BatonAI 保留的参数或环境变量',
  [StatusCode.invalidAgentName]: '请输入有效的智能体名称',
  [StatusCode.invalidAgentAvatar]: '智能体头像无效',
  [StatusCode.agentSkillNotFound]: '该技能尚未分配给这个智能体',
  [StatusCode.memoryNotFound]: '找不到这条记忆',
  [StatusCode.memoryExists]: '原位置已有同名记忆',
  [StatusCode.memoryConflict]: '这条记忆已被智能体更新',
  [StatusCode.memoryTooLarge]: '记忆正文不能超过 8 KB',
  [StatusCode.invalidMemoryPath]: '记忆路径无效',
  [StatusCode.invalidMemory]: '记忆格式无效。标题须为 1–100 字，描述须为 1–200 字，正文不能为空',
  [StatusCode.agentSessionNotFound]: '找不到这段对话',
  [StatusCode.agentSessionDirectoryLocked]: '对话已开始，不能更改工作目录',
  [StatusCode.invalidMemoryToken]: '记忆访问凭证无效',
  [StatusCode.agentSessionInteractionNotPending]: '该交互已结束',
  [StatusCode.agentSessionInvalidInteractionAnswer]: '交互回答无效',
  [StatusCode.invalidConversationStarter]: '请填写完整或移除每条建议后再保存',
  [StatusCode.invalidAgentDescription]: '描述不能超过 255 字',
  [StatusCode.agentSessionBusy]: '智能体正在运行，请稍后重试',
};

export class AgentInputError extends Error {}

export function agentError(cause: unknown): AgentError {
  if (cause instanceof AgentInputError) {
    return { message: cause.message };
  }
  if (cause instanceof DaemonRequestError) {
    const { code, traceId } = cause;
    const message = messages[code] ?? (traceId ? `操作失败（${traceId}）` : '操作失败');
    return { code, traceId: traceId || undefined, message };
  }
  return { message: '操作失败' };
}

export function agentFailure(code: number): DaemonRequestError {
  return new DaemonRequestError(code, messages[code] ?? '操作失败');
}

export type ReportError = (notice: AgentNotice) => void;
