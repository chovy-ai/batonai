import type { ComponentProps } from 'react';
import { RetainedWhileClosed } from './retained-while-closed';

export function renderRetainedPopup(props: ComponentProps<'div'>, state: { open: boolean }) {
  return (
    <div {...props}>
      <RetainedWhileClosed open={state.open}>{props.children}</RetainedWhileClosed>
    </div>
  );
}
