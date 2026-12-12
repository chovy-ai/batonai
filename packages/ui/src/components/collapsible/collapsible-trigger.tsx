import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const CollapsibleTrigger = memo(function CollapsibleTrigger({
  className,
  ...props
}: CollapsiblePrimitive.Trigger.Props) {
  return (
    <CollapsiblePrimitive.Trigger
      className={cn('cursor-pointer', className)}
      data-slot="collapsible-trigger"
      {...props}
    />
  );
});
