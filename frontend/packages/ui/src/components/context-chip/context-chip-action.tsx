import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export type ContextChipActionProps = useRender.ComponentProps<'button'>;

export const ContextChipAction = memo(function ContextChipAction({
  className,
  render,
  ...props
}: ContextChipActionProps) {
  const defaultProps = {
    className: cn(
      'ml-[0.17em] inline-flex size-[1em] shrink-0 cursor-pointer items-center justify-center rounded-sm text-current transition-colors hover:bg-(--context-chip-accent,var(--baton-foreground))/17 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none [&_svg]:size-[0.85em]',
      className,
    ),
    'data-slot': 'context-chip-action',
    type: render ? undefined : ('button' as const),
  };
  return useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(defaultProps, props),
    render,
  });
});
