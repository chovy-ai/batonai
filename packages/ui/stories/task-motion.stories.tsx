import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  CollapsibleRegion,
  KanbanPreviewPanel,
  MotionPresence,
  SelectionBar,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = {
  title: 'Components/Task motion',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;
export default meta;

function Preview() {
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((v) => !v));
  const close = usePersistCallback(() => setOpen(false));
  return (
    <div className="relative h-150 bg-background p-4">
      <Button onClick={toggle}>Toggle Peek</Button>
      <MotionPresence open={open} kind="peek">
        <KanbanPreviewPanel
          title="Stationary shell"
          identifier="BAT-142"
          position={1}
          total={1}
          onNavigate={close}
          onClose={close}
        >
          <p className="text-body">
            200ms enter, 150ms inert exit. Reduced motion removes the transition.
          </p>
        </KanbanPreviewPanel>
      </MotionPresence>
    </div>
  );
}
function Tree() {
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((v) => !v));
  return (
    <div className="w-64 p-4">
      <Button onClick={toggle}>Toggle directory</Button>
      <CollapsibleRegion open={open}>
        <div className="h-30 bg-sidebar p-4 text-body">Local directories</div>
      </CollapsibleRegion>
    </div>
  );
}
function Selection() {
  const [count, setCount] = useState(2);
  const select = usePersistCallback(() => setCount(2));
  const clear = usePersistCallback(() => setCount(0));
  return (
    <div className="relative h-80 p-4">
      <Button onClick={select}>Select tasks</Button>
      <SelectionBar position="overlay" compact count={count} onClear={clear} />
    </div>
  );
}
export const Peek: StoryObj = { render: () => <Preview /> };
export const Directory: StoryObj = { render: () => <Tree /> };
export const Batch: StoryObj = { render: () => <Selection /> };
