import { Select as SelectPrimitive } from '@base-ui/react/select';
import { memo } from 'react';
import { PopupActionsProvider } from '../overlay-support/popup-actions-provider';
import { usePopupActionsRef } from '../overlay-support/use-popup-actions-ref';

function SelectRoot<Value, Multiple extends boolean | undefined = false>(
  props: SelectPrimitive.Root.Props<Value, Multiple>,
) {
  const actionsRef = usePopupActionsRef(props.actionsRef);
  return (
    <PopupActionsProvider value={actionsRef}>
      <SelectPrimitive.Root {...props} actionsRef={actionsRef} />
    </PopupActionsProvider>
  );
}

export const Select = memo(SelectRoot) as typeof SelectRoot;
