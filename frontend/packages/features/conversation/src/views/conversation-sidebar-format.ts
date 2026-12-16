import type { Locale } from '@batonai/ui';
import { useEffect, useState } from 'react';
import type { ConversationDraftItem, ConversationSearchResult } from '../conversation';

const MAX_RECENT_SEARCH_QUERIES = 6;

export function resolveRowProject(
  projectId: string | undefined,
  cwd: string | undefined,
  projectById: ReadonlyMap<string, { readonly title: string; readonly iconDataUrl?: string }>,
  projectByPath: ReadonlyMap<string, { readonly title: string; readonly iconDataUrl?: string }>,
): { readonly title?: string; readonly iconDataUrl?: string } {
  const matched =
    (projectId ? projectById.get(projectId) : undefined) ??
    (cwd ? projectByPath.get(cwd) : undefined);
  if (matched) {
    return matched;
  }
  const fallbackTitle = cwd
    ? cwd.trim().replace(/\/+$/, '').split('/').filter(Boolean).at(-1)
    : undefined;
  return { title: fallbackTitle };
}

export function formatContextUsage(used?: number, limit?: number) {
  if (!used || used <= 0) {
    return null;
  }
  const fmt = (n: number) =>
    n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(1)}M`
      : n >= 1_000
        ? `${Math.round(n / 1_000)}k`
        : String(n);
  const usedStr = fmt(used);
  if (!limit || limit <= 0) {
    return { compact: usedStr, detail: usedStr, toneClass: 'text-muted-foreground' };
  }
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const toneClass =
    pct >= 90
      ? 'text-error-foreground'
      : pct >= 80
        ? 'text-warning-foreground'
        : 'text-muted-foreground';
  return { compact: `${pct}%`, detail: `${usedStr} / ${fmt(limit)}`, toneClass };
}

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function formatCompactRelativeTime(
  iso: string | undefined,
  nowMs: number,
  locale: Locale,
): string | undefined {
  if (!iso) {
    return undefined;
  }
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return undefined;
  }
  const diffMs = Math.max(0, nowMs - timestamp);
  const isEn = locale === 'en-US';
  if (diffMs < MINUTE_MS) {
    return isEn ? 'now' : '刚刚';
  }
  if (diffMs < HOUR_MS) {
    const minutes = Math.floor(diffMs / MINUTE_MS);
    return isEn ? `${minutes}m` : `${minutes} 分钟`;
  }
  if (diffMs < DAY_MS) {
    const hours = Math.floor(diffMs / HOUR_MS);
    return isEn ? `${hours}h` : `${hours} 小时`;
  }
  const days = Math.floor(diffMs / DAY_MS);
  if (days < 30) {
    return isEn ? `${days}d` : `${days} 天`;
  }
  const date = new Date(timestamp);
  return isEn
    ? `${date.getMonth() + 1}/${date.getDate()}`
    : `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

export function formatCompactRunningDuration(
  startedAtIso: string | undefined,
  nowMs: number,
  locale: Locale,
): string | undefined {
  if (!startedAtIso) {
    return undefined;
  }
  const startedMs = Date.parse(startedAtIso);
  if (Number.isNaN(startedMs)) {
    return undefined;
  }
  const elapsedSec = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  const hours = Math.floor(elapsedSec / 3600);
  const minutes = Math.floor((elapsedSec % 3600) / 60);
  const seconds = elapsedSec % 60;
  const isEn = locale === 'en-US';
  if (hours > 0) {
    return isEn ? `${hours}h ${minutes}m` : `${hours} 时 ${minutes} 分`;
  }
  if (minutes > 0) {
    return isEn ? `${minutes}m ${seconds}s` : `${minutes} 分 ${seconds} 秒`;
  }
  return isEn ? `${seconds}s` : `${seconds} 秒`;
}

export function useSharedMinuteTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function useSharedSecondTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) {
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export function buildJumpIndexMap(items: readonly { readonly id: string }[]): Map<string, number> {
  const map = new Map<string, number>();
  items.slice(0, 9).forEach((entry, index) => {
    map.set(entry.id, index + 1);
  });
  return map;
}

export function buildDraftViews(
  drafts: readonly ConversationDraftItem[],
  projectById: ReadonlyMap<string, { readonly title: string; readonly iconDataUrl?: string }>,
  activeDraftId: string | undefined,
  jumpIndexById: ReadonlyMap<string, number>,
  formatAttachments: (count: number) => string,
) {
  return drafts.map((draft) => {
    const project = draft.projectId ? projectById.get(draft.projectId) : undefined;
    const preview =
      draft.previewText ||
      (draft.attachmentCount ? formatAttachments(draft.attachmentCount) : undefined);
    return {
      draftId: draft.draftId,
      projectTitle: project?.title,
      projectIconDataUrl: project?.iconDataUrl,
      preview,
      active: activeDraftId === draft.draftId,
      jumpIndex: jumpIndexById.get(draft.draftId),
    };
  });
}

export function pushRecentSearchQuery(
  existing: readonly string[],
  rawQuery: string,
): readonly string[] {
  const query = rawQuery.trim();
  if (!query) {
    return existing;
  }
  const deduped = existing.filter((item) => item.toLowerCase() !== query.toLowerCase());
  return [query, ...deduped].slice(0, MAX_RECENT_SEARCH_QUERIES);
}

export function buildSearchResultItems(
  results: readonly ConversationSearchResult[],
  activeConversationId: string | undefined,
  minuteNow: number,
  locale: Locale,
  labels: { readonly matchPreview: string; readonly matchCwd: string },
) {
  return results.map((result) => ({
    id: result.conversation.conversationId,
    title: result.conversation.title,
    projectTitle: result.projectTitle,
    projectIconDataUrl: result.projectIconDataUrl,
    matchLabel:
      result.matchField === 'preview'
        ? labels.matchPreview
        : result.matchField === 'cwd'
          ? labels.matchCwd
          : undefined,
    matchSnippet: result.matchSnippet,
    timestamp: formatCompactRelativeTime(
      result.conversation.lastTurnSentAt ?? result.conversation.updatedAt,
      minuteNow,
      locale,
    ),
    archived: result.conversation.archived,
    active: activeConversationId === result.conversation.conversationId,
  }));
}

export function buildProjectOptions(
  projects: readonly {
    readonly id: string;
    readonly title: string;
    readonly iconDataUrl?: string;
  }[],
  pinnedProjectIds: readonly string[],
) {
  const pinnedSet = new Set(pinnedProjectIds);
  return projects.map((project) => ({
    id: project.id,
    title: project.title,
    iconDataUrl: project.iconDataUrl,
    pinned: pinnedSet.has(project.id),
  }));
}
