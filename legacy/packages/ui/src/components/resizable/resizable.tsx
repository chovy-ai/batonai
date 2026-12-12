import { memo } from 'react';
import { Group, type GroupProps } from 'react-resizable-panels';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type ResizableProps = WithoutStyleOverrides<GroupProps>;

export const Resizable = memo(function Resizable(props: ResizableProps) {
  return <Group {...props} data-slot="resizable" className="size-full min-h-0 min-w-0" />;
});
