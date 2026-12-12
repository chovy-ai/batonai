import {
  type MouseEvent,
  memo,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import {
  type SharedTooltipApi,
  SharedTooltipContext,
  type SharedTooltipState,
} from './shared-tooltip-context';

const DEFAULT_DELAY_MS = 350;
const REOPEN_WINDOW_MS = 400;
const CLOSE_GRACE_MS = 100;

function setAriaDescribedBy(element: HTMLElement, id: string, present: boolean) {
  const tokens = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  const next = present
    ? tokens.includes(id)
      ? tokens
      : [...tokens, id]
    : tokens.filter((token) => token !== id);
  if (next.length > 0) {
    element.setAttribute('aria-describedby', next.join(' '));
  } else {
    element.removeAttribute('aria-describedby');
  }
}

interface SharedTooltipProviderProps {
  readonly children: ReactNode;
}

export const SharedTooltipProvider = memo(function SharedTooltipProvider({
  children,
}: SharedTooltipProviderProps) {
  const popupId = useId();
  const [state, setState] = useState<SharedTooltipState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastClosedAtRef = useRef(0);

  const clearPending = usePersistCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  });

  const open = usePersistCallback(
    (next: SharedTooltipState, options?: { readonly immediate?: boolean }) => {
      clearPending();
      const delay = next.delay ?? DEFAULT_DELAY_MS;
      const withinReopenWindow = performance.now() - lastClosedAtRef.current < REOPEN_WINDOW_MS;
      if (options?.immediate || delay <= 0 || state !== null || withinReopenWindow) {
        setState(next);
        return;
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setState(next);
      }, delay);
    },
  );

  const closeNow = usePersistCallback((anchor?: HTMLElement, recordClosedAt = true) => {
    setState((current) => {
      if (!current) {
        return null;
      }
      if (anchor && current.anchor !== anchor) {
        return current;
      }
      if (recordClosedAt) {
        lastClosedAtRef.current = performance.now();
      } else {
        lastClosedAtRef.current = 0;
      }
      return null;
    });
  });

  const close = usePersistCallback(
    (anchor?: HTMLElement, options?: { readonly immediate?: boolean }) => {
      clearPending();
      if (options?.immediate) {
        closeNow(anchor, false);
        return;
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        closeNow(anchor, true);
      }, CLOSE_GRACE_MS);
    },
  );

  const holdOpen = usePersistCallback(() => {
    clearPending();
  });

  const handlePopupMouseLeave = usePersistCallback((event: MouseEvent<HTMLDivElement>) => {
    if (!state) {
      return;
    }
    const next = event.relatedTarget;
    if (next instanceof Node && state.anchor.contains(next)) {
      return;
    }
    close(state.anchor);
  });

  useEffect(() => clearPending, []);

  const activeAnchor = state?.anchor ?? null;
  useEffect(() => {
    if (!activeAnchor) {
      return;
    }
    setAriaDescribedBy(activeAnchor, popupId, true);
    return () => {
      setAriaDescribedBy(activeAnchor, popupId, false);
    };
  }, [activeAnchor, popupId]);

  const api = useMemo<SharedTooltipApi>(
    () => ({ open, close, holdOpen, activeAnchor }),
    [activeAnchor],
  );

  return (
    <SharedTooltipContext.Provider value={api}>
      {children}
      {state ? (
        <Tooltip open>
          <TooltipPopup
            id={popupId}
            anchor={state.anchor}
            side={state.side ?? 'top'}
            align={state.align ?? 'center'}
            sideOffset={state.sideOffset ?? 4}
            variant={state.variant ?? 'default'}
            className={cn('pointer-events-auto', state.className)}
            onMouseEnter={holdOpen}
            onMouseLeave={handlePopupMouseLeave}
          >
            {state.content}
          </TooltipPopup>
        </Tooltip>
      ) : null}
    </SharedTooltipContext.Provider>
  );
});
