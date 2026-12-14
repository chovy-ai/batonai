import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible';
import { memo } from 'react';

export const Collapsible = memo(function Collapsible({
  ...props
}: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
});
