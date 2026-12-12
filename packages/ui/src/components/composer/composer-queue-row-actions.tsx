import { memo, type PointerEvent } from 'react';
import { ArrowUp, ChevronDown, ChevronUp, CornerUpRight, Pencil, X } from '../../icons';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { KbdGroup } from '../kbd/kbd-group';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ComposerQueuePanelLabels } from './composer-queue-panel';

const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => {
  event.preventDefault();
};

export interface ComposerQueueRowActionsProps {
  readonly index: number;
  readonly total: number;
  readonly disabled: boolean;
  readonly editable: boolean;
  readonly canSendNow: boolean;
  readonly isRunning: boolean;
  readonly sendLabel: string;
  readonly steerShortcutKeyParts?: readonly string[];
  readonly labels: ComposerQueuePanelLabels;
  readonly onMoveUp: () => void;
  readonly onMoveDown: () => void;
  readonly onEdit: () => void;
  readonly onSendNow: () => void;
  readonly onRemove: () => void;
}

export const ComposerQueueRowActions = memo(function ComposerQueueRowActions({
  index,
  total,
  disabled,
  editable,
  canSendNow,
  isRunning,
  sendLabel,
  steerShortcutKeyParts,
  labels,
  onMoveUp,
  onMoveDown,
  onEdit,
  onSendNow,
  onRemove,
}: ComposerQueueRowActionsProps) {
  const hasShortcut = Boolean(steerShortcutKeyParts?.length);

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {total > 1 ? (
        <>
          <SharedTooltipTrigger
            label={labels.moveUp}
            side="top"
            render={<span className="inline-flex" />}
          >
            <Button
              variant="ghost-muted"
              size="icon-xs"
              disabled={disabled || index === 0}
              aria-label={labels.moveUp}
              onPointerDown={preventPointerFocus}
              onClick={onMoveUp}
            >
              <ChevronUp aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger
            label={labels.moveDown}
            side="top"
            render={<span className="inline-flex" />}
          >
            <Button
              variant="ghost-muted"
              size="icon-xs"
              disabled={disabled || index === total - 1}
              aria-label={labels.moveDown}
              onPointerDown={preventPointerFocus}
              onClick={onMoveDown}
            >
              <ChevronDown aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        </>
      ) : null}
      <SharedTooltipTrigger
        label={labels.edit}
        side="top"
        render={<span className="inline-flex" />}
      >
        <Button
          variant="ghost-muted"
          size="icon-xs"
          disabled={disabled || !editable}
          aria-label={labels.edit}
          onPointerDown={preventPointerFocus}
          onClick={onEdit}
        >
          <Pencil aria-hidden />
        </Button>
      </SharedTooltipTrigger>
      {canSendNow ? (
        <SharedTooltipTrigger
          label={sendLabel}
          side="top"
          render={<span className="inline-flex" />}
        >
          <Button
            variant="ghost-muted"
            size={hasShortcut ? 'xs' : 'icon-xs'}
            disabled={disabled}
            aria-label={sendLabel}
            onPointerDown={preventPointerFocus}
            onClick={onSendNow}
          >
            {isRunning ? <CornerUpRight aria-hidden /> : <ArrowUp aria-hidden />}
            {steerShortcutKeyParts?.length ? (
              <KbdGroup className="pointer-coarse:hidden">
                {steerShortcutKeyParts.map((part, idx) => (
                  <Kbd key={idx === steerShortcutKeyParts.length - 1 ? 'key' : part}>
                    {part === 'Enter' ? '\u21b5' : part}
                  </Kbd>
                ))}
              </KbdGroup>
            ) : null}
          </Button>
        </SharedTooltipTrigger>
      ) : null}
      <SharedTooltipTrigger
        label={labels.remove}
        side="top"
        render={<span className="inline-flex" />}
      >
        <Button
          variant="ghost-destructive"
          size="icon-xs"
          disabled={disabled}
          aria-label={labels.remove}
          onPointerDown={preventPointerFocus}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
