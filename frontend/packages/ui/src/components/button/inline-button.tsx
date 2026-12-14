import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';
import { memo } from 'react';
import { cn } from '../../lib/cn';

const inlineButtonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center gap-0.5 font-medium underline-offset-2 [text-align:var(--inline-button-text-align,center)] [white-space:var(--inline-button-white-space,nowrap)] hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-64',
  {
    defaultVariants: { tone: 'default' },
    variants: {
      touchTarget: {
        padded: 'pointer-coarse:min-h-11 pointer-coarse:px-1.5',
      },
      tone: {
        default: 'text-foreground',
        muted: 'text-muted-foreground hover:text-foreground',
        destructive: 'text-destructive/80 hover:text-destructive',
        picker:
          'gap-1 text-foreground decoration-from-font underline-offset-4 data-popup-open:underline',
      },
    },
  },
);

export const InlineButton = memo(function InlineButton({
  className,
  tone,
  touchTarget,
  render,
  ...props
}: useRender.ComponentProps<'button'> & VariantProps<typeof inlineButtonVariants>) {
  const defaultProps = {
    className: cn(inlineButtonVariants({ tone, touchTarget }), className),
    'data-slot': 'inline-button',
    type: render ? undefined : ('button' as const),
  };
  return useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(defaultProps, props),
    render,
  });
});
