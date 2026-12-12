import type { VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { groupVariants } from './group-variants';

export const Group = memo(function Group({
  className,
  orientation,
  children,
  ...props
}: {
  className?: string;
  orientation?: VariantProps<typeof groupVariants>['orientation'];
  children: ReactNode;
} & ComponentProps<'fieldset'>) {
  return (
    <fieldset
      className={cn(groupVariants({ orientation }), 'border-0 p-0 m-0 min-w-0', className)}
      data-orientation={orientation}
      data-slot="group"
      {...props}
    >
      {children}
    </fieldset>
  );
});
