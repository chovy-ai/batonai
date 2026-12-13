import {
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  useContext,
  useEffect,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { type SharedTooltipContent, SharedTooltipContext } from './shared-tooltip-context';

export interface SharedTooltipTriggerHandlers {
  readonly onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
  readonly onMouseLeave?: (event: MouseEvent<HTMLElement>) => void;
  readonly onFocus?: (event: FocusEvent<HTMLElement>) => void;
  readonly onBlur?: (event: FocusEvent<HTMLElement>) => void;
  readonly onPointerDown?: (event: PointerEvent<HTMLElement>) => void;
}

export function useSharedTooltip(
  content: SharedTooltipContent | null | undefined,
  existing?: SharedTooltipTriggerHandlers,
): SharedTooltipTriggerHandlers {
  const api = useContext(SharedTooltipContext);
  const apiRef = useRef(api);
  apiRef.current = api;
  const anchorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!content && apiRef.current && anchorRef.current) {
      apiRef.current.close(anchorRef.current, { immediate: true });
    }
  }, [content]);

  useEffect(
    () => () => {
      if (apiRef.current && anchorRef.current) {
        apiRef.current.close(anchorRef.current, { immediate: true });
      }
    },
    [],
  );

  const onMouseEnter = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    existing?.onMouseEnter?.(event);
    if (api && content?.content != null) {
      anchorRef.current = event.currentTarget;
      api.open({ ...content, anchor: event.currentTarget });
    }
  });

  const onMouseLeave = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    existing?.onMouseLeave?.(event);
    api?.close(event.currentTarget);
  });

  const onFocus = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    existing?.onFocus?.(event);
    const focused = event.target instanceof Element ? event.target : event.currentTarget;
    if (api && content?.content != null && focused.matches(':focus-visible')) {
      anchorRef.current = event.currentTarget;
      api.open({ ...content, anchor: event.currentTarget }, { immediate: true });
    }
  });

  const onBlur = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    existing?.onBlur?.(event);
    api?.close(event.currentTarget);
  });

  const onPointerDown = usePersistCallback((event: PointerEvent<HTMLElement>) => {
    existing?.onPointerDown?.(event);
    api?.close(event.currentTarget, { immediate: true });
  });

  return { onMouseEnter, onMouseLeave, onFocus, onBlur, onPointerDown };
}
