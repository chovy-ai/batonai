import { Dialog as CommandDialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';

export const CommandDialogTrigger = memo(function CommandDialogTrigger(
  props: CommandDialogPrimitive.Trigger.Props,
) {
  return <CommandDialogPrimitive.Trigger data-slot="command-dialog-trigger" {...props} />;
});
