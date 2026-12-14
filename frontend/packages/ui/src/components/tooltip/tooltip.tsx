import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { TooltipHoverContext } from './tooltip-hover-context';
import { useTooltipScrollTracker } from './use-tooltip-scroll-tracker';

function TooltipRoot<Payload>(props: TooltipPrimitive.Root.Props<Payload>) {
  const tracker = useTooltipScrollTracker();
  const localActionsRef = useRef<TooltipPrimitive.Root.Actions | null>(null);
  const actionsRef = props.actionsRef ?? localActionsRef;
  useEffect(() => () => tracker?.release(actionsRef), [actionsRef, tracker]);

  const handleOpenChange = usePersistCallback(
    (open: boolean, details: TooltipPrimitive.Root.ChangeEventDetails) => {
      props.onOpenChange?.(open, details);
      if (!open && !details.isCanceled) {
        tracker?.release(actionsRef);
      }
    },
  );

  if (!tracker) {
    return <TooltipPrimitive.Root {...props} />;
  }
  return (
    <TooltipHoverContext value={actionsRef}>
      <TooltipPrimitive.Root {...props} actionsRef={actionsRef} onOpenChange={handleOpenChange} />
    </TooltipHoverContext>
  );
}

export const Tooltip = memo(TooltipRoot) as typeof TooltipRoot;
