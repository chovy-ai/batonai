import type { ComponentProps } from 'react';
import { ClosingPositioner } from './closing-positioner';

export function renderClosingPositioner(props: ComponentProps<'div'>, state: { open: boolean }) {
  return <ClosingPositioner {...props} open={state.open} />;
}
