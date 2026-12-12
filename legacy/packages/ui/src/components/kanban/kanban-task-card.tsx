import { type KeyboardEvent, type MouseEvent, memo, type ReactNode, useId } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { KanbanCard, type KanbanCardProps } from './kanban-card';
import { useKanbanBoardContext } from './kanban-context';
import { activateTaskCard, KanbanTaskCardHeader } from './kanban-task-card-header';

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
  /** Default single-click behavior: 'full' opens directly, 'peek' opens preview while Cmd/Ctrl+Click opens full page. */
  openMode?: 'full' | 'peek';
  /** When provided, renders a subtle selection checkbox on hover or while selected/in selection mode. */
  selectionMode?: boolean;
  onSelectedChange?: (selected: boolean) => void;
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
  openMode = 'full',
  selectionMode = false,
  onSelectedChange,
  onOpen,
  onPreview,
  onKeyDown,
  onClick,
  selected = false,
  className,
  ...props
}: KanbanTaskCardProps) {
  const board = useKanbanBoardContext();
  const isCompact = board?.density === 'compact';
  const titleId = useId();

  const handleClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || !(event.target instanceof Element)) {
      return;
    }
    if (!event.currentTarget.contains(event.target)) {
      return;
    }
    const control = event.target.closest(
      'button, a, input, select, textarea, [role="button"], [role="checkbox"]',
    );
    if (!control || control.id === titleId) {
      activateTaskCard(event, openMode, onOpen, onPreview);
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

  const handleCheckedChange = usePersistCallback((checked: boolean | 'indeterminate') => {
    onSelectedChange?.(checked === true);
  });

  const hasHeader = Boolean(identifier || priority || activity || actions || onSelectedChange);
  const titleStyle = cn(
    'line-clamp-2 text-left font-medium',
    isCompact
      ? 'max-w-[calc(100%_-_12px)] text-balance text-task-body leading-[19px]'
      : 'text-body leading-normal',
    hasHeader && (isCompact ? 'mt-1.25' : 'mt-1'),
  );
  const canClickTitle = Boolean(onOpen || onPreview);

  return (
    <KanbanCard
      aria-labelledby={titleId}
      selected={selected}
      className={className}
      {...props}
      onClick={handleClick}
      onKeyDown={handleKeys}
    >
      {hasHeader && (
        <KanbanTaskCardHeader
          title={title}
          identifier={identifier}
          priority={priority}
          activity={activity}
          actions={actions}
          isCompact={isCompact}
          selected={selected}
          selectionMode={selectionMode}
          hasSelection={Boolean(onSelectedChange)}
          onCheckedChange={handleCheckedChange}
        />
      )}

      {canClickTitle ? (
        <button
          id={titleId}
          type="button"
          className={cn(titleStyle, 'rounded-sm outline-none focus-visible:ring-shadow-control')}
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
      {tags && (
        <div
          className={cn(
            'flex min-w-0 flex-wrap items-center',
            isCompact ? 'mt-2.25 gap-1.5' : 'mt-1.5 gap-1.5',
          )}
        >
          {tags}
        </div>
      )}

      {(assignee || metadata) && (
        <div
          className={cn(
            'flex min-w-0 items-center justify-between gap-2 text-kanban-muted',
            isCompact ? 'mt-2.75 min-h-4.5 text-caption leading-4.5' : 'mt-2 text-caption',
          )}
        >
          {assignee && <div className="flex min-w-0 items-center">{assignee}</div>}
          {metadata && <div className="ml-auto flex shrink-0 items-center gap-2">{metadata}</div>}
        </div>
      )}
    </KanbanCard>
  );
});
