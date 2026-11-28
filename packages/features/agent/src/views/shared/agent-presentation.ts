import type { Locale } from '@batonai/ui';
import { AntigravityLogo, Bot, ClaudeLogo, OpenAIBlossom } from '@batonai/ui/icons';
import type { AgentProvider, AgentStatus } from '../../agent/agent.interface';
import { type AgentMessageKey, agentMessages } from '../i18n';

export const providers = {
  claude: { label: 'Claude Code', icon: ClaudeLogo, command: 'claude' },
  codex: { label: 'Codex', icon: OpenAIBlossom, command: 'codex' },
  antigravity: { label: 'Antigravity', icon: AntigravityLogo, command: 'agy acp' },
  scripted: { label: 'Scripted', icon: Bot, command: undefined },
} satisfies Record<AgentProvider, { label: string; icon: typeof Bot; command?: string }>;

const notInstalled = 'provider_not_installed';

export const statuses = {
  available: { labelKey: 'statusAvailable', dot: 'bg-success-foreground' },
  [notInstalled]: { labelKey: 'statusProviderNotInstalled', dot: 'bg-warning-foreground' },
  archived: { labelKey: 'statusArchived', dot: 'bg-muted-foreground' },
} satisfies Record<AgentStatus, { labelKey: AgentMessageKey; dot: string }>;

const dateFormats: Record<Locale, Intl.DateTimeFormat> = {
  'zh-CN': new Intl.DateTimeFormat('zh-Hans', { dateStyle: 'medium' }),
  'en-US': new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }),
};

export function formatAgentDate(value: string, locale: Locale = agentMessages.getLocale()): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : dateFormats[locale].format(date);
}

export function formatAgentShortDate(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    return '—';
  }
  const formatter = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  return locale === 'zh-CN'
    ? formatter
        .formatToParts(date)
        .map(({ value: part }) => part)
        .join(' ')
    : formatter.format(date);
}

/** Agent commands expose errors through the feature's onError event and editor models. */
export function reportedFailure(): void {}
