import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { Separator } from '../separator/separator';

export const GroupSeparator = memo(function GroupSeparator({
  className,
  orientation = 'vertical',
  ...props
}: {
  className?: string;
} & ComponentProps<typeof Separator>) {
  return (
    <Separator
      className={cn(
        '[[data-slot=input-control]:focus-within+&,[data-slot=input-group]:focus-within+&,[data-slot=select-trigger]:focus-visible+*+&,[data-slot=number-field]:focus-within+input+&]:-translate-x-px pointer-events-none relative z-2 bg-input before:absolute before:inset-0 has-[+[data-slot=input-control]:focus-within,+[data-slot=input-group]:focus-within,+[data-slot=select-trigger]:focus-visible+*,+[data-slot=number-field]:focus-within]:translate-x-px has-[+[data-slot=input-control]:focus-within,+[data-slot=input-group]:focus-within,+[data-slot=select-trigger]:focus-visible+*,+[data-slot=number-field]:focus-within]:bg-ring dark:before:bg-input/32 [[data-slot=input-control]:focus-within+&,[data-slot=input-group]:focus-within+&,[data-slot=select-trigger]:focus-visible+*+&,[data-slot=number-field]:focus-within+&,[data-slot=number-field]:focus-within+input+&]:bg-ring',
        className,
      )}
      orientation={orientation}
      {...props}
    />
  );
});
