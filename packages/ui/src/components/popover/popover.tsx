import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { memo } from 'react';
import { PopupActionsProvider } from '../overlay-support/popup-actions-provider';
import { usePopupActionsRef } from '../overlay-support/use-popup-actions-ref';

function PopoverRoot<Payload = unknown>(props: PopoverPrimitive.Root.Props<Payload>) {
  const actionsRef = usePopupActionsRef(props.actionsRef);
  return (
    <PopupActionsProvider value={actionsRef}>
      <PopoverPrimitive.Root {...props} actionsRef={actionsRef} />
    </PopupActionsProvider>
  );
}

export const Popover = memo(PopoverRoot) as typeof PopoverRoot;
