import type { ConversationStarter } from '../../agent/agent.interface';
import type { AgentMessageKey } from '../i18n';

export function getDefaultStarters(
  t: (key: AgentMessageKey) => string,
): readonly ConversationStarter[] {
  return [
    { label: t('defaultStarter1Label'), prompt: t('defaultStarter1Prompt') },
    { label: t('defaultStarter2Label'), prompt: t('defaultStarter2Prompt') },
    { label: t('defaultStarter3Label'), prompt: t('defaultStarter3Prompt') },
  ];
}
