import { type MouseEvent, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Pin, PinOff } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface ProjectPinButtonProps {
  readonly projectId: string;
  readonly name: string;
  readonly pinned: boolean;
  readonly actionLabel: string;
  readonly shortcutLabel?: string;
  readonly onToggle: (projectId: string) => void;
}

export const ProjectPinButton = memo(function ProjectPinButton({
  projectId,
  pinned,
  actionLabel,
  shortcutLabel,
  onToggle,
}: ProjectPinButtonProps) {
  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handlePointerUp = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handleMouseDown = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  });

  const handleMouseUp = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onToggle(projectId);
  });

  const tooltipLabel = shortcutLabel ? `${actionLabel} (${shortcutLabel})` : actionLabel;

  return (
    <span
      className={cn(
        'group/pin ml-auto flex shrink-0',
        !pinned && 'opacity-0 in-data-highlighted:opacity-100 pointer-coarse:opacity-100',
      )}
    >
      <SharedTooltipTrigger label={tooltipLabel} side="right">
        <Button
          size="icon-xs"
          variant="ghost-muted"
          tabIndex={-1}
          aria-hidden="true"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onClick={handleClick}
        >
          {pinned ? (
            <>
              <Pin className="size-3.5 group-hover/pin:hidden" />
              <PinOff className="hidden size-3.5 group-hover/pin:block" />
            </>
          ) : (
            <Pin className="size-3.5" />
          )}
        </Button>
      </SharedTooltipTrigger>
    </span>
  );
});
