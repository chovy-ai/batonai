import { type FocusEvent, type MouseEvent, useContext } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { type SharedTooltipContent, SharedTooltipContext } from './shared-tooltip-context';

export interface SharedTooltipTriggerHandlers {
  readonly onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
  readonly onMouseLeave?: (event: MouseEvent<HTMLElement>) => void;
  readonly onFocus?: (event: FocusEvent<HTMLElement>) => void;
  readonly onBlur?: (event: FocusEvent<HTMLElement>) => void;
}

export function useSharedTooltip(
  content: SharedTooltipContent | null | undefined,
  existing?: SharedTooltipTriggerHandlers,
): SharedTooltipTriggerHandlers {
  const api = useContext(SharedTooltipContext);

  const onMouseEnter = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    existing?.onMouseEnter?.(event);
    if (api && content?.content != null) {
      api.open({ ...content, anchor: event.currentTarget });
    }
  });

  const onMouseLeave = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    existing?.onMouseLeave?.(event);
    api?.close(event.currentTarget);
  });

  const onFocus = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    existing?.onFocus?.(event);
    if (api && content?.content != null) {
      api.open({ ...content, anchor: event.currentTarget });
    }
  });

  const onBlur = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    existing?.onBlur?.(event);
    api?.close(event.currentTarget);
  });

  return { onMouseEnter, onMouseLeave, onFocus, onBlur };
}
