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
      className="z-10 shrink-0 bg-divider focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-50 aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:cursor-row-resize aria-[orientation=vertical]:w-px aria-[orientation=vertical]:cursor-col-resize hover:bg-muted-foreground data-[separator=active]:bg-foreground data-[separator=hover]:bg-muted-foreground"
    />
  );
});
