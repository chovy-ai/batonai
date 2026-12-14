import { useEffect, useState } from 'react';

export type ComposerRunningAction = 'steer' | 'queue';
export type ComposerSendShortcut = 'modifier_enter' | 'enter' | 'single_line_enter';
export type StopPhase = 'pending' | 'timedOut' | 'landed' | null;
export type ComposerPrimaryDispatchMode = 'send' | 'steer' | 'queue' | 'edit' | 'resume';

export interface ComposerPrimaryActionsLabels {
  readonly send: string;
  readonly sending?: string;
  readonly sendingWhenReady?: string;
  readonly stop: string;
  readonly stopping?: string;
  readonly steer: string;
  readonly queue: string;
  readonly saveEdit: string;
  readonly savingEdit?: string;
  readonly resume?: string;
  readonly steerTooltip?: string;
  readonly queueTooltip?: string;
  readonly compact?: string;
  readonly keep?: string;
  readonly compactAndSend?: string;
  readonly compactAndSendTooltip?: string;
  readonly compactToggleTooltip?: string;
  readonly keepHistoryToggleTooltip?: string;
}

export interface ComposerPrimaryActionsProps {
  readonly isRunning: boolean;
  readonly canInterrupt?: boolean;
  readonly runId?: string;
  readonly canSend: boolean;
  readonly canSteer?: boolean;
  readonly canResume?: boolean;
  readonly isEditing?: boolean;
  readonly isSending?: boolean;
  readonly isSendHeld?: boolean;
  readonly disabled?: boolean;
  readonly sendDisabledReason?: string | null;
  readonly runningAction?: ComposerRunningAction;
  readonly alternateShortcutLabel?: string | null;
  readonly stopShortcutLabel?: string | null;
  readonly compactTokensLabel?: string | null;
  readonly keepFullHistory?: boolean;
  readonly labels: ComposerPrimaryActionsLabels;
  readonly onSubmit: () => void;
  readonly onAlternateSubmit?: () => void;
  readonly onResume?: () => void;
  readonly onToggleKeepFullHistory?: () => void;
  readonly onInterrupt: () => void;
}

export const STOP_BUTTON_CLASS =
  'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-destructive/90 text-on-solid shadow-xs shadow-destructive/24 inset-shadow-control-highlight transition-colors duration-150 hover:bg-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:inset-shadow-control-pressed active:shadow-none disabled:cursor-default disabled:opacity-64 disabled:hover:bg-destructive/90 [&_svg]:pointer-events-none';

export const SUBMIT_BUTTON_CLASS =
  'relative isolate flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full shadow-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background sm:h-8 sm:w-8 [&_svg]:pointer-events-none bg-message-action text-message-action-foreground enabled:cursor-pointer enabled:shadow-message-action/24 enabled:inset-shadow-control-highlight hover:scale-105 hover:bg-message-action-hover active:inset-shadow-control-pressed active:shadow-none disabled:pointer-events-none disabled:bg-foreground/12 disabled:text-muted-foreground disabled:shadow-none disabled:hover:scale-100';

export const COMPACT_TOGGLE_CLASS =
  'flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-foreground/80 tabular-nums outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-64 aria-pressed:bg-accent/60 aria-pressed:text-foreground [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:text-muted-foreground';

const STOP_PENDING_MAX_MS = 10_000;
const STOP_LANDED_CLICK_GUARD_MS = 500;

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /mac/i.test(navigator.platform ?? '');
}

export function resolveDispatchAction(
  runningAction: ComposerRunningAction,
  alternateModifier: boolean,
  canSteer = true,
): ComposerRunningAction {
  if (!canSteer) {
    return 'queue';
  }
  if (!alternateModifier) {
    return runningAction;
  }
  return runningAction === 'steer' ? 'queue' : 'steer';
}

export function resolveStopTooltip(
  stopPhase: StopPhase,
  labels: ComposerPrimaryActionsLabels,
  stopShortcutLabel?: string | null,
): string {
  if (stopPhase === 'pending') {
    return labels.stopping ?? labels.stop;
  }
  return stopShortcutLabel ? `${labels.stop} (${stopShortcutLabel})` : labels.stop;
}

function resolvePrimaryMode(input: {
  readonly showResume: boolean;
  readonly isEditing: boolean;
  readonly isRunning: boolean;
  readonly activeDispatch: ComposerRunningAction;
}): ComposerPrimaryDispatchMode {
  if (input.showResume) {
    return 'resume';
  }
  if (input.isEditing) {
    return 'edit';
  }
  if (!input.isRunning) {
    return 'send';
  }
  return input.activeDispatch === 'queue' ? 'queue' : 'steer';
}

function resolvePrimaryLabel(
  mode: ComposerPrimaryDispatchMode,
  compactsBeforeSend: boolean,
  labels: ComposerPrimaryActionsLabels,
): string {
  if (mode === 'resume') {
    return labels.resume ?? labels.send;
  }
  if (mode === 'edit') {
    return labels.saveEdit;
  }
  if (compactsBeforeSend) {
    return labels.compactAndSend ?? labels.send;
  }
  if (mode === 'queue') {
    return labels.queue;
  }
  return mode === 'steer' ? labels.steer : labels.send;
}

function resolveDispatchTooltip(
  runningAction: ComposerRunningAction,
  alternateShortcutLabel: string | null | undefined,
  labels: ComposerPrimaryActionsLabels,
): string {
  const modifier = isMacPlatform() ? '⌘' : 'Ctrl';
  if (runningAction === 'steer') {
    if (labels.steerTooltip) {
      return labels.steerTooltip;
    }
    return alternateShortcutLabel
      ? `Click to steer, ${modifier}-click or ${alternateShortcutLabel} to queue`
      : `Click to steer, ${modifier}-click to queue`;
  }
  if (labels.queueTooltip) {
    return labels.queueTooltip;
  }
  return alternateShortcutLabel
    ? `Click to queue, ${modifier}-click or ${alternateShortcutLabel} to steer`
    : `Click to queue, ${modifier}-click to steer`;
}

function resolvePrimaryStatus(input: {
  readonly isSendHeld: boolean;
  readonly isSending: boolean;
  readonly isEditing: boolean;
  readonly sendDisabledReason?: string | null;
  readonly label: string;
  readonly labels: ComposerPrimaryActionsLabels;
}): string | null {
  if (input.isSendHeld) {
    return input.labels.sendingWhenReady ?? input.label;
  }
  if (input.sendDisabledReason) {
    return input.sendDisabledReason;
  }
  if (!input.isSending) {
    return null;
  }
  return input.isEditing
    ? (input.labels.savingEdit ?? input.labels.saveEdit)
    : (input.labels.sending ?? input.label);
}

export function resolvePrimaryMeta(input: {
  readonly isEditing: boolean;
  readonly isRunning: boolean;
  readonly showResume: boolean;
  readonly isSending: boolean;
  readonly isSendHeld: boolean;
  readonly canSteer: boolean;
  readonly compactsBeforeSend: boolean;
  readonly sendDisabledReason?: string | null;
  readonly alternateShortcutLabel?: string | null;
  readonly runningAction: ComposerRunningAction;
  readonly activeDispatch: ComposerRunningAction;
  readonly labels: ComposerPrimaryActionsLabels;
}): {
  readonly mode: ComposerPrimaryDispatchMode;
  readonly label: string;
  readonly ariaLabel: string;
  readonly tooltip: string;
} {
  const mode = resolvePrimaryMode(input);
  const label = resolvePrimaryLabel(mode, input.compactsBeforeSend, input.labels);
  const status = resolvePrimaryStatus({ ...input, label });
  let tooltip = label;
  if (status) {
    tooltip = status;
  } else if (input.compactsBeforeSend) {
    tooltip = input.labels.compactAndSendTooltip ?? label;
  } else if (input.isRunning && !input.isEditing && input.canSteer) {
    tooltip = resolveDispatchTooltip(
      input.runningAction,
      input.alternateShortcutLabel,
      input.labels,
    );
  }
  return { mode, label, ariaLabel: status ?? label, tooltip };
}

export function derivePrimaryActionState(
  props: ComposerPrimaryActionsProps,
  stopPhase: StopPhase,
  modifierHeld: boolean,
) {
  const {
    isRunning,
    canInterrupt = isRunning,
    canSend,
    canSteer = true,
    canResume = false,
    isEditing = false,
    isSending = false,
    isSendHeld = false,
    disabled = false,
    sendDisabledReason = null,
    runningAction = 'steer',
    alternateShortcutLabel = null,
    stopShortcutLabel = null,
    compactTokensLabel = null,
    keepFullHistory = false,
    labels,
  } = props;
  const activeDispatch = resolveDispatchAction(runningAction, modifierHeld, canSteer);
  const isStopDisabled = disabled || stopPhase === 'pending';
  const isStopSettling = stopPhase === 'pending' || stopPhase === 'timedOut';
  const showResume = canResume && !canSend && !isEditing;
  const showCompactToggle = Boolean(compactTokensLabel) && !showResume && !isEditing;
  const isBusy = isSending || isSendHeld;
  const stopOnly = (canInterrupt || isStopSettling) && !canSend && !isEditing && !isSendHeld;
  const isPrimaryDisabled =
    disabled || isBusy || sendDisabledReason !== null || (!canSend && !showResume);
  const stopAria = stopPhase === 'pending' ? (labels.stopping ?? labels.stop) : labels.stop;
  const stopTooltip = resolveStopTooltip(stopPhase, labels, stopShortcutLabel);
  const meta = resolvePrimaryMeta({
    isEditing,
    isRunning,
    showResume,
    isSending,
    isSendHeld,
    canSteer,
    compactsBeforeSend: showCompactToggle && !keepFullHistory,
    sendDisabledReason,
    alternateShortcutLabel,
    runningAction,
    activeDispatch,
    labels,
  });

  return {
    canInterrupt,
    canSteer,
    isEditing,
    disabled,
    keepFullHistory,
    isStopDisabled,
    isStopSettling,
    showResume,
    showCompactToggle,
    stopOnly,
    isBusy,
    isPrimaryDisabled,
    stopAria,
    stopTooltip,
    meta,
    canTriggerPrimary:
      stopPhase !== 'landed' && !isBusy && !disabled && sendDisabledReason === null,
  };
}

export function useStopPhase(canInterrupt: boolean, runId?: string, canOperate = true) {
  const [stopPhase, setStopPhase] = useState<StopPhase>(null);
  const [lastRunId, setLastRunId] = useState(runId);

  if (runId !== undefined && lastRunId !== runId) {
    setLastRunId(runId);
    setStopPhase(null);
  } else if (canOperate) {
    if ((stopPhase === 'pending' || stopPhase === 'timedOut') && !canInterrupt) {
      setStopPhase('landed');
    } else if (stopPhase === 'landed' && canInterrupt) {
      setStopPhase(null);
    }
  }

  useEffect(() => {
    if (stopPhase === 'pending') {
      const timer = setTimeout(() => setStopPhase('timedOut'), STOP_PENDING_MAX_MS);
      return () => clearTimeout(timer);
    }
    if (stopPhase === 'landed') {
      const timer = setTimeout(() => setStopPhase(null), STOP_LANDED_CLICK_GUARD_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [stopPhase]);

  return [stopPhase, setStopPhase] as const;
}

export function useShortcutModifierActive(enabled: boolean): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setActive(false);
      return undefined;
    }
    const mac = isMacPlatform();
    const update = (event: KeyboardEvent) => {
      setActive(mac ? event.metaKey : event.ctrlKey);
    };
    const clear = () => setActive(false);
    window.addEventListener('keydown', update);
    window.addEventListener('keyup', update);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', update);
      window.removeEventListener('keyup', update);
      window.removeEventListener('blur', clear);
    };
  }, [enabled]);

  return active;
}
