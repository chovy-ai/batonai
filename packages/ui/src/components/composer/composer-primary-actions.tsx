import { type MouseEvent, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, CornerUpRight, ListPlus } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import {
  type ComposerRunningAction,
  isMacPlatform,
  resolveDispatchAction,
  useShortcutModifierActive,
  useStopPhase,
} from './composer-primary-actions-helpers';

export interface ComposerPrimaryActionsLabels {
  readonly send: string;
  readonly stop: string;
  readonly stopping?: string;
  readonly steer: string;
  readonly queue: string;
  readonly saveEdit: string;
  readonly steerTooltip?: string;
  readonly queueTooltip?: string;
}

export interface ComposerPrimaryActionsProps {
  readonly isRunning: boolean;
  readonly runId?: string;
  readonly canSend: boolean;
  readonly isEditing?: boolean;
  readonly isSending?: boolean;
  readonly disabled?: boolean;
  readonly runningAction?: ComposerRunningAction;
  readonly labels: ComposerPrimaryActionsLabels;
  readonly onSubmit: () => void;
  readonly onAlternateSubmit?: () => void;
  readonly onInterrupt: () => void;
}

const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => {
  event.preventDefault();
};

function resolvePrimaryMeta(
  isEditing: boolean,
  isRunning: boolean,
  dispatch: ComposerRunningAction,
  labels: ComposerPrimaryActionsLabels,
) {
  if (isEditing) {
    return { mode: 'edit', label: labels.saveEdit, tooltip: labels.saveEdit };
  }
  if (!isRunning) {
    return { mode: 'send', label: labels.send, tooltip: labels.send };
  }
  if (dispatch === 'queue') {
    return { mode: 'queue', label: labels.queue, tooltip: labels.queueTooltip ?? labels.queue };
  }
  return { mode: 'steer', label: labels.steer, tooltip: labels.steerTooltip ?? labels.steer };
}

function renderPrimaryGlyph(
  isSending: boolean,
  isEditing: boolean,
  isRunning: boolean,
  dispatch: ComposerRunningAction,
) {
  if (isSending) {
    return <Spinner size="sm" aria-hidden="true" />;
  }
  if (isEditing) {
    return <Check className="size-4" aria-hidden="true" />;
  }
  if (isRunning && dispatch === 'queue') {
    return <ListPlus className="size-4" aria-hidden="true" />;
  }
  if (isRunning) {
    return <CornerUpRight className="size-4" aria-hidden="true" />;
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 11.5V2.5M7 2.5L3 6.5M7 2.5L11 6.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const ComposerPrimaryActions = memo(function ComposerPrimaryActions({
  isRunning,
  runId,
  canSend,
  isEditing = false,
  isSending = false,
  disabled = false,
  runningAction = 'steer',
  labels,
  onSubmit,
  onAlternateSubmit,
  onInterrupt,
}: ComposerPrimaryActionsProps) {
  const [stopPhase, setStopPhase] = useStopPhase(isRunning, runId);
  const modifierHeld = useShortcutModifierActive(isRunning && canSend && !isEditing);
  const activeDispatch = resolveDispatchAction(runningAction, modifierHeld);
  const isStopDisabled = stopPhase === 'pending';

  const handleStopClick = usePersistCallback(() => {
    if (isStopDisabled) {
      return;
    }
    setStopPhase('pending');
    onInterrupt();
  });

  const handlePrimaryClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (stopPhase === 'landed' || isSending || disabled) {
      event.preventDefault();
      return;
    }
    const isModifier = isMacPlatform() ? event.metaKey : event.ctrlKey;
    if (isRunning && !isEditing && isModifier && onAlternateSubmit) {
      onAlternateSubmit();
      return;
    }
    onSubmit();
  });

  const stopLabel = stopPhase === 'pending' ? (labels.stopping ?? labels.stop) : labels.stop;
  const showStopButton = isRunning || stopPhase === 'pending' || stopPhase === 'timedOut';

  const stopButton = showStopButton ? (
    <SharedTooltipTrigger label={stopLabel} side="top">
      <button
        type="button"
        data-slot="composer-stop-button"
        disabled={isStopDisabled}
        aria-label={stopLabel}
        onPointerDown={preventPointerFocus}
        onClick={handleStopClick}
        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-destructive/90 text-on-solid shadow-xs inset-shadow-control-highlight transition-all duration-150 hover:scale-105 hover:bg-destructive active:inset-shadow-control-pressed active:shadow-none disabled:cursor-default disabled:opacity-65 disabled:hover:scale-100"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
          <rect x="2" y="2" width="8" height="8" rx="1.5" />
        </svg>
      </button>
    </SharedTooltipTrigger>
  ) : null;

  if (showStopButton && !canSend && !isEditing) {
    return <div className="flex shrink-0 items-center gap-1.5">{stopButton}</div>;
  }

  const meta = resolvePrimaryMeta(isEditing, isRunning, activeDispatch, labels);
  const isPrimaryDisabled = disabled || isSending || !canSend;

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <SharedTooltipTrigger label={meta.tooltip} side="top">
        <button
          type="button"
          data-slot="composer-submit-button"
          data-dispatch-mode={meta.mode}
          disabled={isPrimaryDisabled}
          aria-label={meta.label}
          aria-busy={isSending || undefined}
          onPointerDown={preventPointerFocus}
          onClick={handlePrimaryClick}
          className={cn(
            'relative isolate flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full shadow-xs transition-all duration-150',
            'bg-message-action text-message-action-foreground enabled:cursor-pointer enabled:shadow-message-action/24 enabled:inset-shadow-control-highlight hover:scale-105 hover:bg-message-action-hover active:inset-shadow-control-pressed active:shadow-none',
            'disabled:pointer-events-none disabled:bg-foreground/12 disabled:text-muted-foreground disabled:shadow-none disabled:hover:scale-100',
          )}
        >
          {renderPrimaryGlyph(isSending, isEditing, isRunning, activeDispatch)}
        </button>
      </SharedTooltipTrigger>
      {stopButton}
    </div>
  );
});
