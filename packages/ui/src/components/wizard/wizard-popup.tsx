import { type ComponentProps, memo } from 'react';
import { DialogPopup } from '../dialog/dialog-popup';

export const WizardPopup = memo(function WizardPopup({
  children,
  size = 'default',
  ...props
}: Omit<ComponentProps<typeof DialogPopup>, 'className' | 'style'> & {
  readonly size?: 'default' | 'wide';
}) {
  return (
    <DialogPopup {...props} className={size === 'wide' ? 'max-w-3xl' : 'max-w-xl'}>
      <div className="flex min-h-0 flex-col overflow-x-clip">{children}</div>
    </DialogPopup>
  );
});
