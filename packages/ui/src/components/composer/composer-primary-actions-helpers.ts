import { useEffect, useState } from 'react';

export type ComposerRunningAction = 'steer' | 'queue';
export type ComposerSendShortcut = 'modifier_enter' | 'enter' | 'single_line_enter';
export type StopPhase = 'pending' | 'timedOut' | 'landed' | null;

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
): ComposerRunningAction {
  if (!alternateModifier) {
    return runningAction;
  }
  return runningAction === 'steer' ? 'queue' : 'steer';
}

export function useStopPhase(isRunning: boolean, runId?: string) {
  const [stopPhase, setStopPhase] = useState<StopPhase>(null);
  const [lastRunId, setLastRunId] = useState(runId);

  if (runId !== undefined && lastRunId !== runId) {
    setLastRunId(runId);
    setStopPhase(null);
  } else if ((stopPhase === 'pending' || stopPhase === 'timedOut') && !isRunning) {
    setStopPhase('landed');
  } else if (stopPhase === 'landed' && isRunning) {
    setStopPhase(null);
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
