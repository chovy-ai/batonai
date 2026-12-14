import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { memo } from 'react';
import { ControlledOpenContext } from '../dialog/controlled-open-context';

function AlertDialogRoot<Payload>(props: AlertDialogPrimitive.Root.Props<Payload>) {
  return (
    <ControlledOpenContext value={props.open}>
      <AlertDialogPrimitive.Root {...props} />
    </ControlledOpenContext>
  );
}

export const AlertDialog = memo(AlertDialogRoot) as typeof AlertDialogRoot;
