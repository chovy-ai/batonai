import { Tooltip as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';

type TooltipProviderProps = ComponentProps<typeof Primitive.Provider>;

export function TooltipProvider({ delayDuration = 400, ...props }: TooltipProviderProps) {
  return <Primitive.Provider delayDuration={delayDuration} {...props} />;
}
