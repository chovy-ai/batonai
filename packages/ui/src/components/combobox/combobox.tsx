import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo, useMemo, useRef } from 'react';
import { PopupActionsProvider } from '../overlay-support/popup-actions-provider';
import { usePopupActionsRef } from '../overlay-support/use-popup-actions-ref';
import { ComboboxContext } from './combobox-context';

function ComboboxRoot<Value, Multiple extends boolean | undefined = false>(
  props: ComboboxPrimitive.Root.Props<Value, Multiple>,
) {
  const chipsRef = useRef<Element | null>(null);
  const actionsRef = usePopupActionsRef(props.actionsRef);
  const multiple = !!props.multiple;
  const value = useMemo(() => ({ chipsRef, multiple }), [multiple]);
  return (
    <ComboboxContext value={value}>
      <PopupActionsProvider value={actionsRef}>
        <ComboboxPrimitive.Root {...props} actionsRef={actionsRef} />
      </PopupActionsProvider>
    </ComboboxContext>
  );
}

export const Combobox = memo(ComboboxRoot) as typeof ComboboxRoot;
