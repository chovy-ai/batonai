import { memo, type PointerEvent, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { PullRequestActorAvatar } from '../pull-request/pull-request-actor-avatar';
import type { PullRequestActorView } from '../pull-request/pull-request-presentation';
import type { PullRequestReviewThreadView } from '../pull-request/pull-request-review-thread-card';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface InlineReviewThreadsProps<
  TThread extends PullRequestReviewThreadView = PullRequestReviewThreadView,
> {
  readonly threads: readonly TThread[];
  readonly resolvedLabel: (count: number) => string;
  readonly renderThread: (thread: TThread, hidden: boolean) => ReactNode;
}

function InlineReviewThreadsInner<TThread extends PullRequestReviewThreadView>({
  threads,
  resolvedLabel,
  renderThread,
}: InlineReviewThreadsProps<TThread>) {
  const [shown, setShown] = useState<ReadonlySet<string>>(() => new Set());

  // A conversation seen open stays shown once resolved, so it does not vanish under the reader.
  const open = threads.filter((thread) => !thread.isResolved);
  if (open.some((thread) => !shown.has(thread.nativeRef))) {
    setShown(new Set([...shown, ...open.map((thread) => thread.nativeRef)]));
  }

  const resolved = threads.filter((thread) => thread.isResolved);
  const expanded = resolved.every((thread) => shown.has(thread.nativeRef));

  const authors = new Map<string, PullRequestActorView | undefined>();
  for (const comment of resolved.flatMap((thread) => thread.comments)) {
    authors.set(comment.author?.login ?? 'ghost', comment.author);
  }
  if (authors.size === 0 && resolved.length > 0) {
    authors.set('ghost', undefined);
  }

  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handleTogglePill = usePersistCallback(() => {
    setShown(new Set((expanded ? open : threads).map((thread) => thread.nativeRef)));
  });

  const label = resolved.length > 0 ? resolvedLabel(resolved.length) : '';

  return (
    <>
      {resolved.length > 0 ? (
        <SharedTooltipTrigger label={label} side="left">
          <button
            type="button"
            data-resolved-threads=""
            aria-label={label}
            aria-expanded={expanded}
            contentEditable={false}
            onPointerDown={handlePointerDown}
            onClick={handleTogglePill}
            className="absolute right-3 bottom-full flex h-[var(--diffs-line-height,20px)] cursor-pointer items-center -space-x-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {[...authors].slice(0, 3).map(([login, author]) => (
              <PullRequestActorAvatar
                key={login}
                actor={author}
                className="size-4 ring-1 ring-background"
              />
            ))}
          </button>
        </SharedTooltipTrigger>
      ) : null}
      {threads.map((thread) =>
        renderThread(thread, thread.isResolved && !shown.has(thread.nativeRef)),
      )}
    </>
  );
}

export const InlineReviewThreads = memo(
  InlineReviewThreadsInner,
) as typeof InlineReviewThreadsInner;
