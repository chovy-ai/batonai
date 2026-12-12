import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo, use } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { TooltipHoverContext } from './tooltip-hover-context';
import { useTooltipScrollTracker } from './use-tooltip-scroll-tracker';

export const TooltipTrigger = memo(function TooltipTrigger(props: TooltipPrimitive.Trigger.Props) {
  const tracker = useTooltipScrollTracker();
  const actionsRef = use(TooltipHoverContext);
  const handleMouseEnter: NonNullable<TooltipPrimitive.Trigger.Props['onMouseEnter']> =
    usePersistCallback((event) => {
      props.onMouseEnter?.(event);
      if (tracker && actionsRef) {
        tracker.hover(event.currentTarget, actionsRef, () => actionsRef.current?.close());
      }
    });
  if (!tracker || !actionsRef) {
    return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
  }
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      {...props}
      onMouseEnter={handleMouseEnter}
    />
  );
});
