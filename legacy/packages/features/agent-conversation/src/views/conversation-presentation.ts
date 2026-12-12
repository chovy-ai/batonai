export {
  compactWorkdir,
  countDiffLines,
  type DiffLineStats,
  formatTurnDuration,
  summarizeTurnWork,
} from '@batonai/ui/components';

import { conversationMessages } from './i18n';

export const providerLabels = {
  claude: 'Claude Code',
  codex: 'Codex',
  antigravity: 'Antigravity',
};

/** Display name of a provider; unknown providers such as dev fixtures show their ID. */
export function providerName(provider: string): string {
  return provider === 'claude' || provider === 'codex' || provider === 'antigravity'
    ? providerLabels[provider]
    : provider;
}

export function conversationTitle(title: string | undefined): string {
  return title?.trim() || conversationMessages.t('untitledConversation');
}

/** Extracts a compact 2-character uppercase monogram for a project badge. */
export function projectMonogram(name: string | undefined): string {
  const trimmed = name?.trim();
  if (!trimmed) {
    return '';
  }
  const parts = trimmed
    .split(/[/\\._\-\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const last = parts.at(-1) ?? trimmed;
  if (parts.length >= 2) {
    const a = parts.at(-2)?.[0] ?? '';
    const b = last[0] ?? '';
    return `${a}${b}`.toUpperCase();
  }
  return last.slice(0, 2).toUpperCase();
}

/** Formats an ISO timestamp into T3-style compact monospace relative time (now / 4m / 2h / 3d). */
export function formatCompactRelativeTime(iso: string | undefined, nowMs = Date.now()): string {
  if (!iso) {
    return '';
  }
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) {
    return '';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) {
    return 'now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}m`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `${diffHour}h`;
  }
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) {
    return `${diffDay}d`;
  }
  const diffMonth = Math.floor(diffDay / 30);
  return `${diffMonth}mo`;
}

/** Extracts the last path segment as a display name fallback. */
export function pathBasename(path: string | undefined): string {
  const trimmed = path?.trim();
  if (!trimmed) {
    return '';
  }
  return (
    trimmed
      .split(/[/\\]+/)
      .filter(Boolean)
      .at(-1) ?? trimmed
  );
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

/** Formats an ISO timestamp into compact localized timestamp ("今天 14:22", "昨天 09:10", "11-24 18:05"). */
export function formatMessageTimestamp(
  iso: string | undefined,
  nowMs = Date.now(),
): string | undefined {
  if (!iso) {
    return undefined;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  const now = new Date(nowMs);
  const time = `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return conversationMessages.t('todayAt', { time });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) {
    return conversationMessages.t('yesterdayAt', { time });
  }
  if (date.getFullYear() === now.getFullYear()) {
    return `${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())} ${time}`;
  }
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())} ${time}`;
}
