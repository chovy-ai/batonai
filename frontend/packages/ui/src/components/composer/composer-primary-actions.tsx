import { type MouseEvent, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, CornerUpRight, ListPlus, Minimize2, Play } from '../../icons';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import {
  COMPACT_TOGGLE_CLASS,
  type ComposerPrimaryActionsLabels,
  type ComposerPrimaryActionsProps,
  type ComposerPrimaryDispatchMode,
  derivePrimaryActionState,
  isMacPlatform,
  STOP_BUTTON_CLASS,
  SUBMIT_BUTTON_CLASS,
  useShortcutModifierActive,
  useStopPhase,
} from './composer-primary-actions-helpers';

export type { ComposerPrimaryActionsLabels, ComposerPrimaryActionsProps };

const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => {
  event.preventDefault();
};

function renderPrimaryGlyph(isBusy: boolean, mode: ComposerPrimaryDispatchMode) {
  if (isBusy) {
    return <Spinner size="sm" aria-hidden="true" />;
  }
  switch (mode) {
    case 'resume':
      return <Play className="size-4 fill-current" aria-hidden="true" />;
    case 'edit':
      return <Check className="size-4" aria-hidden="true" />;
    case 'queue':
      return <ListPlus className="size-4" aria-hidden="true" />;
    case 'steer':
      return <CornerUpRight className="size-4" aria-hidden="true" />;
    default:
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
}

function renderStopButton(
  tooltip: string,
  ariaLabel: string,
  disabled: boolean,
  onClick: () => void,
) {
  return (
    <SharedTooltipTrigger label={tooltip} side="top" render={<span className="inline-flex" />}>
      <button
        type="button"
        data-slot="composer-stop-button"
        disabled={disabled}
        aria-label={ariaLabel}
        onPointerDown={preventPointerFocus}
        onClick={onClick}
        className={STOP_BUTTON_CLASS}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
          <rect x="2" y="2" width="8" height="8" rx="1.5" />
        </svg>
      </button>
    </SharedTooltipTrigger>
  );
}

function renderCompactToggle(
  tokensLabel: string,
  keepFullHistory: boolean,
  disabled: boolean,
  labels: ComposerPrimaryActionsLabels,
  onClick: () => void,
) {
  const tooltip = keepFullHistory
    ? (labels.keepHistoryToggleTooltip ?? 'Click to compact history before sending')
    : (labels.compactToggleTooltip ?? 'Click to keep full history');
  return (
    <SharedTooltipTrigger label={tooltip} side="top" render={<span className="inline-flex" />}>
      <button
        type="button"
        data-slot="composer-compact-toggle"
        aria-pressed={!keepFullHistory}
        disabled={disabled}
        onPointerDown={preventPointerFocus}
        onClick={onClick}
        className={COMPACT_TOGGLE_CLASS}
      >
        <Minimize2 aria-hidden="true" />
        <span>{keepFullHistory ? (labels.keep ?? 'Keep') : (labels.compact ?? 'Compact')}</span>
        <span className="text-muted-foreground">{tokensLabel}</span>
      </button>
    </SharedTooltipTrigger>
  );
}

export const ComposerPrimaryActions = memo(function ComposerPrimaryActions(
  props: ComposerPrimaryActionsProps,
) {
  const canInterrupt = props.canInterrupt ?? props.isRunning;
  const [stopPhase, setStopPhase] = useStopPhase(canInterrupt, props.runId, !props.disabled);
  const modifierHeld = useShortcutModifierActive(
    props.isRunning && props.canSend && !props.isEditing && (props.canSteer ?? true),
  );
  const state = derivePrimaryActionState(props, stopPhase, modifierHeld);

  const handleStopClick = usePersistCallback(() => {
    if (!state.isStopDisabled) {
      setStopPhase('pending');
      props.onInterrupt();
    }
  });
  const handlePrimaryClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!state.canTriggerPrimary) {
      event.preventDefault();
      return;
    }
    if (state.showResume) {
      props.onResume?.();
      return;
    }
    const isModifier = isMacPlatform() ? event.metaKey : event.ctrlKey;
    if (
      props.isRunning &&
      !state.isEditing &&
      state.canSteer &&
      isModifier &&
      props.onAlternateSubmit
    ) {
      props.onAlternateSubmit();
      return;
    }
    props.onSubmit();
  });

  const stopNode = renderStopButton(
    state.stopTooltip,
    state.stopAria,
    state.isStopDisabled,
    handleStopClick,
  );
  if (state.stopOnly) {
    return <div className="flex shrink-0 items-center gap-1.5">{stopNode}</div>;
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {state.showCompactToggle && props.compactTokensLabel && props.onToggleKeepFullHistory
        ? renderCompactToggle(
            props.compactTokensLabel,
            state.keepFullHistory,
            state.disabled,
            props.labels,
            props.onToggleKeepFullHistory,
          )
        : null}
      <SharedTooltipTrigger
        label={state.meta.tooltip}
        side="top"
        render={<span className="inline-flex" />}
      >
        <button
          type="button"
          data-slot="composer-submit-button"
          data-dispatch-mode={state.meta.mode}
          disabled={state.isPrimaryDisabled}
          aria-label={state.meta.ariaLabel}
          aria-busy={state.isBusy || undefined}
          onPointerDown={preventPointerFocus}
          onClick={handlePrimaryClick}
          className={SUBMIT_BUTTON_CLASS}
        >
          {renderPrimaryGlyph(state.isBusy, state.meta.mode)}
        </button>
      </SharedTooltipTrigger>
      {state.isStopSettling ? stopNode : null}
    </div>
  );
});
