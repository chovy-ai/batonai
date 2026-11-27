import { type MouseEvent, memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Checkbox } from '../checkbox/checkbox';

export function activateTaskCard(
  event: MouseEvent<HTMLElement>,
  openMode: 'full' | 'peek',
  onOpen?: () => void,
  onPreview?: () => void,
): void {
  const isMetaOpen = event.metaKey || event.ctrlKey;
  if (openMode === 'peek') {
    if (isMetaOpen) {
      onOpen?.();
      return;
    }
    if (onPreview) {
      onPreview();
      return;
    }
    onOpen?.();
    return;
  }
  if (event.shiftKey && !isMetaOpen && onPreview) {
    onPreview();
    return;
  }
  onOpen?.();
}

export interface KanbanTaskCardHeaderProps {
  title: string;
  identifier?: string;
  priority?: ReactNode;
  activity?: ReactNode;
  actions?: ReactNode;
  isCompact: boolean;
  selected: boolean;
  selectionMode: boolean;
  hasSelection: boolean;
  onCheckedChange: (checked: boolean | 'indeterminate') => void;
}

export const KanbanTaskCardHeader = memo(function KanbanTaskCardHeader({
  title,
  identifier,
  priority,
  activity,
  actions,
  isCompact,
  selected,
  selectionMode,
  hasSelection,
  onCheckedChange,
}: KanbanTaskCardHeaderProps) {
  const t = useTranslator(uiMessages);
  const checkboxLabel = t('selectItem', { label: identifier ?? title });

  return (
    <div
      className={cn('flex min-w-0 items-center justify-between gap-2', isCompact ? 'h-4.5' : 'h-5')}
    >
      <div
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-kanban-muted',
          isCompact ? 'text-task-code' : 'text-caption',
        )}
      >
        {hasSelection &&
          (isCompact ? (
            <span
              className={cn(
                'flex size-4 shrink-0 items-center justify-center',
                selected
                  ? 'flex'
                  : 'hidden group-hover/kanban-card:flex group-focus-within/kanban-card:flex',
              )}
            >
              <Checkbox
                size="xs"
                checked={selected}
                onCheckedChange={onCheckedChange}
                aria-label={checkboxLabel}
              />
            </span>
          ) : (
            <span
              className={cn(
                'flex shrink-0 items-center transition-[width,margin,opacity] duration-150',
                selected || selectionMode
                  ? 'w-4 opacity-100'
                  : '-mr-1.5 w-0 overflow-hidden opacity-0 group-hover/kanban-card:mr-0 group-hover/kanban-card:w-4 group-hover/kanban-card:overflow-visible group-hover/kanban-card:opacity-100 group-focus-within/kanban-card:mr-0 group-focus-within/kanban-card:w-4 group-focus-within/kanban-card:overflow-visible group-focus-within/kanban-card:opacity-100',
              )}
            >
              <Checkbox
                checked={selected}
                onCheckedChange={onCheckedChange}
                aria-label={checkboxLabel}
              />
            </span>
          ))}
        {priority &&
          (isCompact && hasSelection ? (
            <span
              className={cn(
                'flex size-4 shrink-0 items-center justify-center',
                selected
                  ? 'hidden'
                  : 'group-hover/kanban-card:hidden group-focus-within/kanban-card:hidden',
              )}
            >
              {priority}
            </span>
          ) : (
            priority
          ))}
        {identifier && <span className="truncate font-mono">{identifier}</span>}
      </div>
      {(activity || actions) && (
        <div className="flex shrink-0 items-center gap-1">
          {activity}
          {actions}
        </div>
      )}
    </div>
  );
});
