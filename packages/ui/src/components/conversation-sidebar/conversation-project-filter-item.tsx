import { type MouseEvent, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Folder, FolderPlus, Pin, PinOff } from '../../icons';
import { cn } from '../../lib/cn';
import { buttonVariants } from '../button/button-variants';
import { ComboboxItem } from '../combobox/combobox-item';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { SidebarProjectOption } from './conversation-project-filter-logic';
import { ConversationProjectIcon } from './conversation-project-icon';

export type { SidebarProjectOption } from './conversation-project-filter-logic';

export function renderProjectTriggerIcon(selected: readonly SidebarProjectOption[]) {
  if (selected.length === 0) {
    return <Folder className="size-4" />;
  }
  if (selected.length === 1) {
    return (
      <span className="flex shrink-0">
        <ConversationProjectIcon
          title={selected[0]?.title}
          iconDataUrl={selected[0]?.iconDataUrl}
          className="size-4"
        />
      </span>
    );
  }
  return (
    <span className="flex shrink-0">
      <span className="flex">
        <ConversationProjectIcon
          title={selected[0]?.title}
          iconDataUrl={selected[0]?.iconDataUrl}
          className="size-3.5"
        />
      </span>
      <span className="-ml-1 flex rounded-sm bg-sidebar ring-2 ring-sidebar">
        <ConversationProjectIcon
          title={selected[1]?.title}
          iconDataUrl={selected[1]?.iconDataUrl}
          className="size-3.5"
        />
      </span>
    </span>
  );
}

export function renderProjectFilterActionRows(
  addProjectValue: string,
  allProjectsValue: string,
  addProjectLabel: string,
  allProjectsLabel: string,
  allSelected: boolean,
) {
  return (
    <>
      <ComboboxItem
        value={addProjectValue}
        hideIndicator
        selectedFill={false}
        data-selected={undefined}
      >
        <FolderPlus className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm">{addProjectLabel}</span>
        <span className="ml-auto size-7 shrink-0 sm:size-6" />
      </ComboboxItem>
      <ComboboxItem
        value={allProjectsValue}
        hideIndicator
        selectedFill={false}
        aria-selected={allSelected}
        data-selected={undefined}
      >
        <span className="relative flex shrink-0">
          <Folder className="size-4 shrink-0" aria-hidden />
          {allSelected ? (
            <span className="pointer-events-none absolute -right-1 -bottom-1 grid size-3 place-items-center rounded-full bg-primary ring-2 ring-popover">
              <Check className="size-2 text-primary-foreground" strokeWidth={4} aria-hidden />
            </span>
          ) : null}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">{allProjectsLabel}</span>
        <span className="ml-auto size-7 shrink-0 sm:size-6" />
      </ComboboxItem>
    </>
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
  const handleStopPointer = usePersistCallback((event: PointerEvent<HTMLSpanElement>) => {
    event.stopPropagation();
  });
  const handlePreventMouseDown = usePersistCallback((event: MouseEvent<HTMLSpanElement>) => {
    event.preventDefault();
  });
  const handleStopMouseUp = usePersistCallback((event: MouseEvent<HTMLSpanElement>) => {
    event.stopPropagation();
  });
  const handleTogglePin = usePersistCallback((event: MouseEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onTogglePin?.(project.id);
  });

  return (
    <ComboboxItem
      value={project.id}
      hideIndicator
      selectedFill={false}
      aria-selected={selected}
      data-selected={undefined}
      className="group/project-item"
    >
      <span className="relative flex shrink-0">
        <ConversationProjectIcon
          title={project.title}
          iconDataUrl={project.iconDataUrl}
          className="size-4 shrink-0"
        />
        {selected ? (
          <span className="pointer-events-none absolute -right-1 -bottom-1 grid size-3 place-items-center rounded-full bg-primary ring-2 ring-popover">
            <Check className="size-2 text-primary-foreground" strokeWidth={4} aria-hidden />
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">{project.title}</span>
      {onTogglePin ? (
        <span
          className={cn(
            'group/pin ml-auto flex shrink-0',
            !project.pinned &&
              'opacity-0 pointer-coarse:opacity-100 in-data-highlighted:opacity-100 group-hover/project-item:opacity-100 focus-within:opacity-100',
          )}
        >
          <SharedTooltipTrigger label={project.pinned ? unpinLabel : pinLabel} side="right">
            <span
              aria-hidden="true"
              data-slot="project-pin-toggle"
              data-pinned={project.pinned || undefined}
              className={buttonVariants({ variant: 'ghost-muted', size: 'icon-xs' })}
              onPointerDown={handleStopPointer}
              onPointerUp={handleStopPointer}
              onMouseDown={handlePreventMouseDown}
              onMouseUp={handleStopMouseUp}
              onClick={handleTogglePin}
            >
              {project.pinned ? (
                <>
                  <Pin className="size-3.5 group-hover/pin:hidden" />
                  <PinOff className="hidden size-3.5 group-hover/pin:block" />
                </>
              ) : (
                <Pin className="size-3.5" />
              )}
            </span>
          </SharedTooltipTrigger>
        </span>
      ) : (
        <span className="ml-auto size-7 shrink-0 sm:size-6" />
      )}
    </ComboboxItem>
  );
});
