import { memo } from 'react';
import { Separator, type SeparatorProps } from 'react-resizable-panels';
import { GripHorizontal, GripVertical } from '../icons';
import type { WithoutStyleOverrides } from '../lib/component-props';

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
      className="group z-10 flex shrink-0 items-center justify-center bg-border focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-50 aria-[orientation=horizontal]:h-2 aria-[orientation=vertical]:w-2 data-[separator=active]:bg-brand-muted"
    >
      <GripVertical
        size={12}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground group-aria-[orientation=horizontal]:hidden"
      />
      <GripHorizontal
        size={12}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground group-aria-[orientation=vertical]:hidden"
      />
    </Separator>
  );
});
