import type { PullRequestReviewThreadView } from '../pull-request/pull-request-review-thread-card';

export interface InlineReviewThreadCardLabels {
  readonly open: string;
  readonly resolved: string;
  readonly outdated: string;
  readonly commentCount: (count: number) => string;
  readonly resolve: string;
  readonly unresolve: string;
  readonly replyAction: string;
  readonly replyPlaceholder: string;
  readonly cancel: string;
}

export interface InlineReviewThreadCardProps {
  readonly scopeKey?: string;
  readonly reviewThread: PullRequestReviewThreadView;
  readonly busy?: boolean;
  readonly hidden?: boolean;
  readonly locale?: string;
  readonly labels: InlineReviewThreadCardLabels;
  readonly onReply: (nativeRef: string, body: string) => Promise<boolean> | boolean;
  readonly onToggleResolved: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
}

export interface UnsentInlineReply {
  readonly text: string;
  readonly open: boolean;
}

const NO_REPLY: UnsentInlineReply = { text: '', open: false };

// The diff viewer remounts a file's conversations when a refresh re-keys it, so drafts live outside.
const unsentReplies = new Map<string, UnsentInlineReply>();
const listeners = new Set<() => void>();

export function subscribeUnsentInlineReplies(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getUnsentInlineReply(key: string): UnsentInlineReply {
  return unsentReplies.get(key) ?? NO_REPLY;
}

export function updateUnsentInlineReply(key: string, patch: Partial<UnsentInlineReply>): void {
  const next = { ...(unsentReplies.get(key) ?? NO_REPLY), ...patch };
  if (next.text === '' && !next.open) {
    unsentReplies.delete(key);
  } else {
    unsentReplies.set(key, next);
  }
  for (const listener of listeners) {
    listener();
  }
}
