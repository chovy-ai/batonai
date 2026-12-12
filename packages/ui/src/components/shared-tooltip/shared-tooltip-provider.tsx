import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import {
  type SharedTooltipApi,
  SharedTooltipContext,
  type SharedTooltipState,
} from './shared-tooltip-context';

const DEFAULT_DELAY_MS = 350;

interface SharedTooltipProviderProps {
  readonly children: ReactNode;
}

export const SharedTooltipProvider = memo(function SharedTooltipProvider({
  children,
}: SharedTooltipProviderProps) {
  const [state, setState] = useState<SharedTooltipState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPending = usePersistCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  });

  const open = usePersistCallback((next: SharedTooltipState) => {
    clearPending();
    const delay = next.delay ?? DEFAULT_DELAY_MS;
    if (delay <= 0 || state !== null) {
      setState(next);
      return;
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setState(next);
    }, delay);
  });

  const close = usePersistCallback((anchor?: HTMLElement) => {
    clearPending();
    setState((current) => {
      if (!current) {
        return null;
      }
      if (anchor && current.anchor !== anchor) {
        return current;
      }
      return null;
    });
  });

  useEffect(() => clearPending, []);

  const api = useMemo<SharedTooltipApi>(
    () => ({ open, close, activeAnchor: state?.anchor ?? null }),
    [state?.anchor],
  );

  return (
    <SharedTooltipContext.Provider value={api}>
      {children}
      {state ? (
        <Tooltip open>
          <TooltipPopup
            anchor={state.anchor}
            side={state.side ?? 'top'}
            align={state.align ?? 'center'}
            sideOffset={state.sideOffset ?? 6}
            className={state.className}
          >
            {state.content}
          </TooltipPopup>
        </Tooltip>
      ) : null}
    </SharedTooltipContext.Provider>
  );
});
