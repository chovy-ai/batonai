import { memo, type ReactNode } from 'react';
import { DialogDescription } from '../dialog/dialog-description';
import { DialogHeader } from '../dialog/dialog-header';
import { DialogTitle } from '../dialog/dialog-title';

export const WizardHeader = memo(function WizardHeader({
  title,
  description,
  identity,
  children,
}: {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly identity?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <DialogHeader>
      <DialogTitle className={identity ? 'sr-only' : undefined}>{title}</DialogTitle>
      {identity}
      {description ? <DialogDescription>{description}</DialogDescription> : null}
      {children}
    </DialogHeader>
  );
});
