import { type MouseEvent, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Folder, Pin, PinOff } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { ComboboxItem } from '../combobox/combobox-item';
import { ConversationProjectIcon } from './conversation-project-icon';

export interface SidebarProjectOption {
  readonly id: string;
  readonly title: string;
  readonly iconDataUrl?: string;
  readonly pinned?: boolean;
}

export function hasShiftKey(event?: Event): boolean {
  return Boolean(event && 'shiftKey' in event && event.shiftKey);
}

export function renderProjectTriggerIcon(selected: readonly SidebarProjectOption[]) {
  if (selected.length === 0) {
    return <Folder className="size-4" />;
  }
  if (selected.length === 1) {
    return <ConversationProjectIcon iconDataUrl={selected[0]?.iconDataUrl} className="size-4" />;
  }
  return (
    <span className="flex items-center">
      <ConversationProjectIcon iconDataUrl={selected[0]?.iconDataUrl} className="size-3.5" />
      <ConversationProjectIcon
        iconDataUrl={selected[1]?.iconDataUrl}
        className="-ml-1.5 size-3.5 rounded-xs bg-sidebar ring-1 ring-sidebar"
      />
    </span>
  );
}

export interface ConversationProjectFilterItemProps {
  readonly project: SidebarProjectOption;
  readonly selected: boolean;
  readonly pinLabel: string;
  readonly unpinLabel: string;
  readonly onTogglePin?: (projectId: string) => void;
}

export const ConversationProjectFilterItem = memo(function ConversationProjectFilterItem({
  project,
  selected,
  pinLabel,
  unpinLabel,
  onTogglePin,
}: ConversationProjectFilterItemProps) {
  const handleStopPointer = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handleStopMouse = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handleTogglePin = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onTogglePin?.(project.id);
  });

  return (
    <ComboboxItem
      value={project.id}
      selectedFill={false}
      data-selected={selected || undefined}
      className="group/project-item"
    >
      <span className="relative flex shrink-0 items-center justify-center">
        <ConversationProjectIcon iconDataUrl={project.iconDataUrl} className="size-4" />
        {selected ? (
          <span className="absolute -right-1 -bottom-1 flex size-3 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-2" aria-hidden />
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1 truncate">{project.title}</span>
      {onTogglePin ? (
        <Button
          variant="ghost-muted"
          size="icon-micro"
          aria-label={project.pinned ? unpinLabel : pinLabel}
          onPointerDown={handleStopPointer}
          onMouseDown={handleStopMouse}
          onClick={handleTogglePin}
          className={cn(
            'shrink-0 transition-opacity',
            project.pinned
              ? 'opacity-100'
              : 'opacity-0 group-hover/project-item:opacity-100 focus-visible:opacity-100',
          )}
        >
          {project.pinned ? <PinOff className="size-3" /> : <Pin className="size-3" />}
        </Button>
      ) : null}
    </ComboboxItem>
  );
});
