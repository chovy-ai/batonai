import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const CollapsiblePanel = memo(function CollapsiblePanel({
  className,
  animate = true,
  ...props
}: CollapsiblePrimitive.Panel.Props & { animate?: boolean }) {
  return (
    <CollapsiblePrimitive.Panel
      className={cn(
        'overflow-hidden',
        animate &&
          'h-(--collapsible-panel-height) transition-[height] duration-200 motion-reduce:transition-none data-ending-style:h-0 data-starting-style:h-0 data-open:data-ending-style:[height:var(--collapsible-panel-height)]',
        className,
      )}
      data-slot="collapsible-panel"
      {...props}
    />
  );
});
