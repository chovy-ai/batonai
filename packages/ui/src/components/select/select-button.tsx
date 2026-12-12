import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import type { VariantProps } from 'class-variance-authority';
import { memo } from 'react';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { selectTriggerVariants } from './select-shared';

export const SelectButton = memo(function SelectButton({
  className,
  size = 'default',
  children,
  render,
  ...props
}: useRender.ComponentProps<'button'> & Pick<VariantProps<typeof selectTriggerVariants>, 'size'>) {
  const defaultProps = {
    className: cn(selectTriggerVariants({ size }), className),
    'data-slot': 'select-trigger',
    type: render ? undefined : ('button' as const),
  };
  return useRender({
    defaultTagName: 'button',
    props: {
      ...mergeProps<'button'>(defaultProps, props),
      children: (
        <>
          <span className="min-w-0 flex-1 truncate text-left">{children}</span>
          <ChevronDown aria-hidden className="-me-1 size-3.5 shrink-0 opacity-70" />
        </>
      ),
    },
    render,
  });
});
