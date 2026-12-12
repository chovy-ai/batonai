import { uiMessages } from '../../i18n/ui-messages';

export interface DiffLineStats {
  readonly additions: number;
  readonly deletions: number;
}

/** Shortens a full filesystem path for compact monospace display. */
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
    return `${Number(totalSec.toFixed(1))}s`;
  }
  const minutes = Math.floor(totalSec / 60);
  const seconds = Math.round(totalSec % 60);
  if (seconds === 60) {
    return `${minutes + 1}m 0s`;
  }
  return `${minutes}m ${seconds}s`;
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

/** Derives a concise localized action summary from unique turn item kinds. */
export function summarizeTurnWork(kinds: readonly string[]): string {
  const set = new Set(kinds);
  const parts: string[] = [];
  if (set.has('file_change')) {
    parts.push(uiMessages.t('conversationWorkEditedFiles'));
  }
  if (set.has('command')) {
    parts.push(uiMessages.t('conversationWorkRanCommand'));
  }
  if (set.has('tool') || set.has('tool_call')) {
    parts.push(uiMessages.t('conversationWorkCalledTool'));
  }
  if (set.has('compaction')) {
    parts.push(uiMessages.t('conversationWorkCompactedContext'));
  }
  if (parts.length > 0) {
    const joined =
      parts.length === 1
        ? (parts[0] ?? uiMessages.t('conversationWorkCompleted'))
        : `${parts.slice(0, -1).join(uiMessages.t('conversationWorkJoinSep'))}${uiMessages.t('conversationWorkJoinLast')}${parts.at(-1)}`;
    return uiMessages.getLocale() === 'en-US'
      ? `${joined.slice(0, 1).toUpperCase()}${joined.slice(1)}`
      : joined;
  }
  if (set.has('reasoning')) {
    return uiMessages.t('conversationWorkAnalyzed');
  }
  return uiMessages.t('conversationWorkCompleted');
}
