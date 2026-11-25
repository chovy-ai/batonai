import type { Agent, AgentInput, AgentProvider, ProviderRuntime } from '@batonai/data-service';
import type { AgentInputErrors } from '../agent.interface';
import { agentCoreMessages } from './i18n';

export function providerHint(
  provider: AgentProvider | undefined,
  providers: readonly ProviderRuntime[],
): string | undefined {
  if (!provider) {
    return agentCoreMessages.t('hintSelectProvider');
  }
  if (providers.some((runtime) => runtime.provider === provider && !runtime.available)) {
    return agentCoreMessages.t('hintProviderNotInstalled');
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
      errors.name = agentCoreMessages.t('errorInvalidAgentName');
    } else if ([...agents].some((agent) => agent.agentId !== agentId && agent.name === name)) {
      errors.name = agentCoreMessages.t('errorAgentNameUsed');
    }
  }
  if (input.description !== undefined && [...input.description].length > 255) {
    errors.description = agentCoreMessages.t('errorInvalidAgentDescription');
  }
  if (
    input.conversationStarters &&
    (input.conversationStarters.length > 3 ||
      input.conversationStarters.some(
        ({ label, prompt }) =>
          !label.trim() || [...label].length > 80 || !prompt.trim() || [...prompt].length > 4000,
      ))
  ) {
    errors.conversationStarters = agentCoreMessages.t('errorInvalidConversationStarter');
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
