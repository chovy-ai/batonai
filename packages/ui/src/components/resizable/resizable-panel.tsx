import { memo } from 'react';
import { Panel, type PanelProps } from 'react-resizable-panels';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type ResizablePanelProps = WithoutStyleOverrides<PanelProps>;

export const ResizablePanel = memo(function ResizablePanel(props: ResizablePanelProps) {
  return <Panel {...props} data-slot="resizable-panel" className="min-h-0 min-w-0" />;
});
