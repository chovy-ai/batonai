import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { PopupActionsProvider } from '../overlay-support/popup-actions-provider';
import { usePopupActionsRef } from '../overlay-support/use-popup-actions-ref';

function MenuRoot<Payload>(props: MenuPrimitive.Root.Props<Payload>) {
  const actionsRef = usePopupActionsRef(props.actionsRef);
  return (
    <PopupActionsProvider value={actionsRef}>
      <MenuPrimitive.Root {...props} actionsRef={actionsRef} />
    </PopupActionsProvider>
  );
}

export const Menu = memo(MenuRoot) as typeof MenuRoot;
