import { type ComponentProps, memo } from 'react';
import { Button, type ButtonVariant } from '../button/button';

type DialogActionProps = Omit<ComponentProps<typeof Button>, 'variant'> & {
  variant?: Exclude<ButtonVariant, `${string}destructive${string}`>;
};

export const DialogAction = memo(function DialogAction(props: DialogActionProps) {
  return <Button data-slot="dialog-action" {...props} />;
});
