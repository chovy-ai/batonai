import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronRight, GitPullRequest } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Link } from '../link/link';
import { TaskPill } from './task-pill';
import { taskTextWidth } from './task-text-width';

export interface PullRequestPanelProps {
  readonly title: string;
  readonly emptyLabel: string;
  readonly items: readonly {
    readonly id: string;
    readonly title: string;
    readonly href: string;
    readonly number: number;
    readonly added: number;
    readonly removed: number;
    readonly checks: 'passed' | 'pending' | 'failed';
    readonly checksLabel: string;
  }[];
}

/** Linked pull-request summaries. Check state is supplied by the caller, never inferred. */
export const PullRequestPanel = memo(function PullRequestPanel({
  title,
  emptyLabel,
  items,
}: PullRequestPanelProps) {
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((value) => !value));
  const titleWidth = useMemo(() => ({ minWidth: taskTextWidth(title, 12.5, 600) }), [title]);
  return (
    <section data-slot="pull-request-panel" className="flex flex-col gap-2">
      <div className="flex h-4 self-start">
        <Button size="inline" variant="subtle" aria-expanded={open} onClick={toggle}>
          <span
            style={titleWidth}
            className="-translate-y-(--baton-task-code-baseline-offset) text-left text-task-property font-semibold"
          >
            {title}
          </span>
          {open ? (
            <ChevronDown
              size={12}
              strokeWidth={1.85}
              aria-hidden="true"
              className="translate-y-(--baton-task-text-baseline-offset) text-faint-foreground"
            />
          ) : (
            <ChevronRight
              size={12}
              strokeWidth={1.85}
              aria-hidden="true"
              className="translate-y-(--baton-task-text-baseline-offset) text-faint-foreground"
            />
          )}
          {items.length > 0 && (
            <Badge
              size="xs"
              variant="secondary"
              className="ml-0.5 h-4.5 min-w-5 translate-y-(--baton-task-text-baseline-offset) justify-center rounded-full border-0 px-1.5 py-0 font-mono text-micro ring-shadow-divider"
            >
              <span className="-translate-y-[0.2px]">{items.length}</span>
            </Badge>
          )}
        </Button>
      </div>
      {open &&
        (items.length ? (
          items.map((item) => (
            <div key={item.id} className="rounded-lg bg-card px-2.5 pt-2.75 pb-2.5 ring-shadow">
              <Link
                href={item.href}
                target="_blank"
                variant="unstyled"
                className="flex min-w-0 items-center gap-1.5 text-task-property leading-4 font-medium text-foreground"
              >
                <GitPullRequest
                  size={14}
                  aria-hidden="true"
                  className="shrink-0 text-success-foreground"
                />
                <span className="truncate">{item.title}</span>
              </Link>
              <div className="mt-1.5 flex h-4.75 items-center justify-between pl-5 text-task-chip">
                <span className="flex -translate-y-px font-mono">
                  <span className="min-w-7 text-muted-foreground">{`#${item.number}`}</span>
                  <span className="min-w-7.5 font-medium text-diff-add-foreground">
                    +{item.added}
                  </span>
                  <span className="font-medium text-diff-del-foreground">-{item.removed}</span>
                </span>
                <TaskPill
                  size="check"
                  label={item.checksLabel}
                  variant={
                    item.checks === 'passed'
                      ? 'success'
                      : item.checks === 'failed'
                        ? 'destructive'
                        : 'warning'
                  }
                />
              </div>
            </div>
          ))
        ) : (
          <p className="flex min-h-15.5 items-center rounded-lg bg-card px-2.5 text-caption text-muted-foreground ring-shadow-divider">
            {emptyLabel}
          </p>
        ))}
    </section>
  );
});
