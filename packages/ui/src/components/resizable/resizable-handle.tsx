import { memo } from 'react';
import { Separator, type SeparatorProps } from 'react-resizable-panels';
import type { WithoutStyleOverrides } from '../../lib/component-props';

interface ResizableHandleProps extends WithoutStyleOverrides<SeparatorProps> {
  label: string;
}

export const ResizableHandle = memo(function ResizableHandle({
  label,
  ...props
}: ResizableHandleProps) {
  return (
    <Separator
      {...props}
      data-slot="resizable-handle"
      aria-label={label}
      className="z-10 shrink-0 bg-border focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-50 aria-[orientation=horizontal]:h-px aria-[orientation=vertical]:w-px data-[separator=active]:bg-muted-foreground data-[separator=hover]:bg-muted-foreground"
    />
  );
});
