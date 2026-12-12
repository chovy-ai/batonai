import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface TaskCommentCardProps {
  readonly id?: string;
  readonly compact?: boolean;
  readonly avatar?: ReactNode;
  readonly author: string;
  readonly timestamp: ReactNode;
  readonly actions?: ReactNode;
  readonly mention?: ReactNode;
  readonly children: ReactNode;
}

/** Comment surface shared by Peek and full-page task threads. Actions occupy no text space. */
export const TaskCommentCard = memo(function TaskCommentCard({
  id,
  compact = false,
  avatar,
  author,
  timestamp,
  actions,
  mention,
  children,
}: TaskCommentCardProps) {
  return (
    <article
      id={id}
      data-slot="task-comment-card"
      className={cn(
        'group/comment motion-safe:animate-[baton-fade-in_var(--baton-duration-reply)_var(--baton-ease-overlay)] relative rounded-(--baton-radius-task-comment) bg-attachment px-3 pt-2.75 ring-shadow',
        compact ? 'pb-1.5' : 'pb-1.75',
      )}
    >
      <header className="flex h-4.5 items-center gap-2 text-caption text-muted-foreground">
        <span className="flex items-center gap-1.75 text-[13px] font-semibold text-foreground">
          {avatar}
          <span className="-translate-y-px">{author}</span>
        </span>
        <span className="inline-flex -translate-y-px items-center gap-2">{timestamp}</span>
      </header>
      {actions && (
        <div className="absolute right-2.5 top-2.25 flex h-5.5 items-center gap-0.5 rounded-md bg-popover px-1 opacity-0 motion-safe:transition-opacity motion-safe:duration-(--baton-duration-overlay) ring-shadow-control group-hover/comment:opacity-100 focus-within:opacity-100">
          {actions}
        </div>
      )}
      <div className="mt-1.75 text-task-body leading-5.25 text-foreground">
        {mention && <span className="mr-1.75 inline-flex align-top">{mention}</span>}
        {children}
      </div>
    </article>
  );
});
