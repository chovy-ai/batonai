import { type KeyboardEvent, type MouseEvent, memo, type ReactNode, useId } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { KanbanCard, type KanbanCardProps } from './kanban-card';

export interface KanbanTaskCardProps extends Omit<KanbanCardProps, 'children' | 'title'> {
  title: string;
  identifier?: string;
  description?: string;
  priority?: ReactNode;
  activity?: ReactNode;
  tags?: ReactNode;
  assignee?: ReactNode;
  metadata?: ReactNode;
  actions?: ReactNode;
  onOpen?: () => void;
  onPreview?: () => void;
}

/** The slots allow the caller to supply read-only values or interactive property controls. */
export const KanbanTaskCard = memo(function KanbanTaskCard({
  title,
  identifier,
  description,
  priority,
  activity,
  tags,
  assignee,
  metadata,
  actions,
  onOpen,
  onPreview,
  onKeyDown,
  onClick,
  ...props
}: KanbanTaskCardProps) {
  const titleId = useId();
  const activate = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    if (event.shiftKey && !event.metaKey && !event.ctrlKey && onPreview) {
      onPreview();
      return;
    }
    onOpen?.();
  });

  const handleClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || !(event.target instanceof Element)) {
      return;
    }
    if (!event.currentTarget.contains(event.target)) {
      return;
    }
    const control = event.target.closest('button, a, input, select, textarea, [role="button"]');
    if (!control || control.id === titleId) {
      activate(event);
    }
  });

  const handleKeys = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event);
    if (!onPreview || event.defaultPrevented || event.key !== ' ' || event.repeat) {
      return;
    }
    if (event.target === event.currentTarget || (event.target as HTMLElement).id === titleId) {
      event.preventDefault();
      onPreview();
    }
  });

  const hasHeader = identifier || priority || activity || actions;
  const titleStyle = cn(
    'line-clamp-2 text-left text-body leading-normal font-medium',
    hasHeader && 'mt-1',
  );

  return (
    <KanbanCard aria-labelledby={titleId} {...props} onClick={handleClick} onKeyDown={handleKeys}>
      {hasHeader && (
        <div className="flex h-5 min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-caption text-kanban-muted">
            {priority}
            {identifier && <span className="truncate">{identifier}</span>}
          </div>
          {(activity || actions) && (
            <div className="flex shrink-0 items-center gap-1">
              {activity}
              {actions && (
                <div className="opacity-0 motion-safe:transition-opacity group-hover/kanban-card:opacity-100 group-focus-within/kanban-card:opacity-100 has-[[data-state=open]]:opacity-100">
                  {actions}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {onOpen ? (
        <button
          id={titleId}
          type="button"
          className={cn(
            titleStyle,
            'rounded-sm focus-visible:outline-2 focus-visible:outline-ring',
          )}
        >
          {title}
        </button>
      ) : (
        <p id={titleId} className={titleStyle}>
          {title}
        </p>
      )}

      {description && (
        <p className="mt-1 line-clamp-1 text-caption text-kanban-muted">{description}</p>
      )}
      {tags && <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">{tags}</div>}

      {(assignee || metadata) && (
        <div className="mt-2 flex min-w-0 items-center justify-between gap-2 text-caption text-kanban-muted">
          {assignee && <div className="min-w-0">{assignee}</div>}
          {metadata && <div className="ml-auto flex shrink-0 items-center gap-2">{metadata}</div>}
        </div>
      )}
    </KanbanCard>
  );
});
