import type { Agent, AgentInput, AgentProvider, ProviderRuntime } from '@batonai/data-service';
import type { AgentInputErrors } from '../agent.interface';

export function providerHint(
  provider: AgentProvider | undefined,
  providers: readonly ProviderRuntime[],
): string | undefined {
  if (!provider) {
    return '请选择 Provider';
  }
  if (providers.some((runtime) => runtime.provider === provider && !runtime.available)) {
    return 'Provider 未安装';
  }
  return undefined;
}

export function validateAgentInput(
  input: AgentInput,
  agents: Iterable<Agent>,
  agentId?: string,
): AgentInputErrors {
  const errors: Partial<Record<keyof AgentInputErrors, string>> = {};
  const name = input.name?.trim();
  if (input.name !== undefined) {
    if (!name || name.includes('\0')) {
      errors.name = '请输入有效的智能体名称';
    } else if ([...agents].some((agent) => agent.agentId !== agentId && agent.name === name)) {
      errors.name = '智能体名称已被使用';
    }
  }
  if (input.description !== undefined && [...input.description].length > 255) {
    errors.description = '描述不能超过 255 字';
  }
  if (
    input.conversationStarters &&
    (input.conversationStarters.length > 3 ||
      input.conversationStarters.some(
        ({ label, prompt }) =>
          !label.trim() || [...label].length > 80 || !prompt.trim() || [...prompt].length > 4000,
      ))
  ) {
    errors.conversationStarters = '请填写完整或移除每条建议后再保存';
  }
  return errors;
}

export function validSkillPath(path: string, existing: Iterable<string>): boolean {
  const key = path.toLowerCase();
  const segments = key.split('/');
  if (
    segments[0] === 'skill.md' ||
    key.includes('..') ||
    /[\\:\0]/.test(key) ||
    segments.some((part) => !part || part === '.')
  ) {
    return false;
  }
  return ![...existing].some((other) => {
    const lower = other.toLowerCase();
    return lower === key || lower.startsWith(`${key}/`) || key.startsWith(`${lower}/`);
  });
}
