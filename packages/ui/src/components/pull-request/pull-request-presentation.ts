const HEX_6_RE = /^[0-9a-f]{6}$/i;
const HEX_3_RE = /^[0-9a-f]{3}$/i;

export type PullRequestStatusKind = 'open' | 'closed' | 'merged';
export type PullRequestChecksKind =
  | 'none'
  | 'pending'
  | 'running'
  | 'passed'
  | 'failed'
  | 'cancelled';
export type PullRequestReviewKind = 'none' | 'pending' | 'approved' | 'changes_requested';

export interface PullRequestLabelView {
  readonly name: string;
  readonly color?: string;
  readonly description?: string;
}

export interface PullRequestActorView {
  readonly login: string;
  readonly avatarUrl?: string;
  readonly htmlUrl?: string;
}

export type PullRequestTimelineRowItem =
  | {
      readonly kind: 'opened';
      readonly id: string;
      readonly timestamp: string;
      readonly actor: PullRequestActorView;
      readonly label: string;
    }
  | {
      readonly kind: 'commit';
      readonly id: string;
      readonly timestamp: string;
      readonly sha: string;
      readonly message: string;
      readonly authorLabel: string;
      readonly htmlUrl?: string;
    }
  | {
      readonly kind: 'comment_group';
      readonly id: string;
      readonly timestamp: string;
      readonly groupLabel: string;
      readonly comments: readonly {
        readonly id: number;
        readonly actor?: PullRequestActorView;
        readonly body: string;
        readonly timestamp: string;
      }[];
    }
  | {
      readonly kind: 'review';
      readonly id: string;
      readonly timestamp: string;
      readonly actor?: PullRequestActorView;
      readonly verdictLabel: string;
      readonly state: string;
      readonly body: string;
    }
  | {
      readonly kind: 'merged';
      readonly id: string;
      readonly timestamp: string;
      readonly label: string;
    }
  | {
      readonly kind: 'closed';
      readonly id: string;
      readonly timestamp: string;
      readonly label: string;
    };

/** Normalizes a 3- or 6-character GitHub label hex code into a CSS hex color string. */
export function normalizeLabelHexColor(raw?: string): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  const stripped = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (HEX_6_RE.test(stripped)) {
    return `#${stripped.toLowerCase()}`;
  }
  if (HEX_3_RE.test(stripped)) {
    const [r, g, b] = stripped.toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return undefined;
}

/** Formats large diff line counts compactly (e.g. 1.2k). */
export function formatDiffCount(count: number): string {
  const safe = Math.max(0, Math.round(count));
  if (safe < 1000) {
    return String(safe);
  }
  if (safe < 10_000) {
    return `${(safe / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${Math.round(safe / 1000)}k`;
}

/** Formats an ISO timestamp into a concise relative time string using Intl.RelativeTimeFormat. */
export function formatRelativeTime(iso: string, locale = 'en-US', nowMs = Date.now()): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) {
    return '';
  }
  const diffSeconds = Math.round((timestamp - nowMs) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
  if (absSeconds < 60) {
    return rtf.format(diffSeconds, 'second');
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return rtf.format(diffMinutes, 'minute');
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, 'hour');
  }
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) {
    return rtf.format(diffDays, 'day');
  }
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) {
    return rtf.format(diffMonths, 'month');
  }
  return rtf.format(Math.round(diffDays / 365), 'year');
}

const queryGraphemes =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

/** Truncates a search query cleanly along grapheme cluster boundaries. */
export function truncateQueryGraphemes(query: string, maxLength = 48): string {
  if (query.length <= maxLength) {
    return query;
  }
  if (!queryGraphemes) {
    return `${query.slice(0, maxLength).trimEnd()}…`;
  }
  let shown = '';
  for (const { segment } of queryGraphemes.segment(query)) {
    if (shown.length + segment.length > maxLength) {
      break;
    }
    shown += segment;
  }
  return `${shown.trimEnd()}…`;
}
