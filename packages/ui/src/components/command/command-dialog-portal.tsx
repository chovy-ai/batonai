import { Dialog as CommandDialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { usePortalContainer } from '../overlay-support/use-portal-container';

export const CommandDialogPortal = memo(function CommandDialogPortal(
  props: CommandDialogPrimitive.Portal.Props,
) {
  return <CommandDialogPrimitive.Portal container={usePortalContainer()} {...props} />;
});
