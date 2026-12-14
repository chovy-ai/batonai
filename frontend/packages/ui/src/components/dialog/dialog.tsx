import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { ControlledOpenContext } from './controlled-open-context';

function DialogRoot<Payload>(props: DialogPrimitive.Root.Props<Payload>) {
  return (
    <ControlledOpenContext value={props.open}>
      <DialogPrimitive.Root {...props} />
    </ControlledOpenContext>
  );
}

export const Dialog = memo(DialogRoot) as typeof DialogRoot;
