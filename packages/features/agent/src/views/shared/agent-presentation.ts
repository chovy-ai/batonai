import { Bot, ClaudeLogo, OpenAIBlossom } from '@batonai/ui/icons';
import type { AgentProvider, AgentStatus } from '../../agent/agent.interface';

export const providers = {
  claude: { label: 'Claude Code', icon: ClaudeLogo, command: 'claude' },
  codex: { label: 'Codex', icon: OpenAIBlossom, command: 'codex' },
  scripted: { label: 'Scripted', icon: Bot, command: undefined },
} satisfies Record<AgentProvider, { label: string; icon: typeof Bot; command?: string }>;

const notInstalled = 'provider_not_installed';

export const statuses = {
  available: { label: '可用', dot: 'bg-success-foreground' },
  [notInstalled]: { label: 'Provider 未安装', dot: 'bg-warning-foreground' },
  archived: { label: '已归档', dot: 'bg-muted-foreground' },
} satisfies Record<AgentStatus, { label: string; dot: string }>;

const dateFormat = new Intl.DateTimeFormat('zh-Hans', { dateStyle: 'medium' });
export function formatAgentDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : dateFormat.format(date);
}

/** Agent commands expose errors through the feature's onError event and editor models. */
export function reportedFailure(): void {}
