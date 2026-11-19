import { memo } from 'react';
import { Dialog, type DialogProps } from '../dialog/dialog';

interface SheetProps extends Omit<DialogProps, 'placement'> {
  side?: 'left' | 'right';
}

export const Sheet = memo(function Sheet({ side = 'right', ...props }: SheetProps) {
  return <Dialog {...props} placement={side} />;
});
