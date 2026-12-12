import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { ControlledOpenContext } from '../dialog/controlled-open-context';

function SheetRoot<Payload>(props: SheetPrimitive.Root.Props<Payload>) {
  return (
    <ControlledOpenContext value={props.open}>
      <SheetPrimitive.Root {...props} />
    </ControlledOpenContext>
  );
}

export const Sheet = memo(SheetRoot) as typeof SheetRoot;
