import { memo, type ReactNode, use, useState } from 'react';
import { ControlledOpenContext } from './controlled-open-context';

export const RetainedWhileClosed = memo(function RetainedWhileClosed({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const controlledOpen = use(ControlledOpenContext);
  const isOpen = open && controlledOpen !== false;
  const [retained, setRetained] = useState(children);
  if (isOpen && retained !== children) {
    setRetained(children);
  }
  return isOpen ? children : retained;
});
