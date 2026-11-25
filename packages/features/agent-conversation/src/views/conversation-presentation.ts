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

/** Shortens a full filesystem path for compact Line-3 monospace display. */
export function compactWorkdir(cwd: string | undefined): string {
  const trimmed = cwd?.trim();
  if (!trimmed) {
    return '';
  }
  const normalized = trimmed.replace(/^\/Users\/[^/]+/, '~').replace(/^\/home\/[^/]+/, '~');
  const segments = normalized.split(/[/\\]+/).filter(Boolean);
  if (segments.length <= 2) {
    return normalized;
  }
  return `${segments[0] === '~' ? '~/' : ''}${segments.slice(-2).join('/')}`;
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

/** Formats turn duration from ISO timestamps: <60s -> "18.2s", >=60s -> "1m 24s". */
export function formatTurnDuration(
  startedAt: string | undefined,
  completedAt: string | undefined,
): string | undefined {
  if (!startedAt || !completedAt) {
    return undefined;
  }
  const start = Date.parse(startedAt);
  const end = Date.parse(completedAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return undefined;
  }
  const totalSec = (end - start) / 1000;
  if (totalSec < 60) {
    return `${totalSec.toFixed(1)}s`;
  }
  const minutes = Math.floor(totalSec / 60);
  const seconds = Math.round(totalSec % 60);
  if (seconds === 60) {
    return `${minutes + 1}m 0s`;
  }
  return `${minutes}m ${seconds}s`;
}

/** Derives a concise localized action summary from unique turn item kinds. */
export function summarizeTurnWork(kinds: readonly string[]): string {
  const set = new Set(kinds);
  const parts: string[] = [];
  if (set.has('file_change')) {
    parts.push(conversationMessages.t('workEditedFiles'));
  }
  if (set.has('command')) {
    parts.push(conversationMessages.t('workRanCommand'));
  }
  if (set.has('tool')) {
    parts.push(conversationMessages.t('workCalledTool'));
  }
  if (set.has('compaction')) {
    parts.push(conversationMessages.t('workCompactedContext'));
  }
  if (parts.length > 0) {
    const joined =
      parts.length === 1
        ? (parts[0] ?? conversationMessages.t('workCompleted'))
        : `${parts.slice(0, -1).join(conversationMessages.t('workJoinSep'))}${conversationMessages.t('workJoinLast')}${parts.at(-1)}`;
    return conversationMessages.getLocale() === 'en-US'
      ? `${joined.slice(0, 1).toUpperCase()}${joined.slice(1)}`
      : joined;
  }
  if (set.has('reasoning')) {
    return conversationMessages.t('workAnalyzed');
  }
  return conversationMessages.t('workCompleted');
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

export interface DiffLineStats {
  readonly additions: number;
  readonly deletions: number;
}

/** Counts added and deleted lines from a unified diff string. */
export function countDiffLines(diff: string | undefined): DiffLineStats | undefined {
  if (!diff) {
    return undefined;
  }
  let additions = 0;
  let deletions = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) {
      continue;
    }
    if (line.startsWith('+')) {
      additions += 1;
    } else if (line.startsWith('-')) {
      deletions += 1;
    }
  }
  if (additions === 0 && deletions === 0) {
    return undefined;
  }
  return { additions, deletions };
}
