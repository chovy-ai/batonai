import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { usePortalContainer } from '../overlay-support/use-portal-container';

export const SheetPortal = memo(function SheetPortal(props: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal container={usePortalContainer()} {...props} />;
});
