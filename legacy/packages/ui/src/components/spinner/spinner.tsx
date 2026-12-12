import { type ComponentProps, memo } from 'react';
import { LoaderCircle } from '../../icons';
import type { WithoutStyleOverrides } from '../../lib/component-props';

const sizes = { sm: 12, inline: 14, default: 16, lg: 20 } as const;

type SpinnerProps = Omit<
  WithoutStyleOverrides<ComponentProps<typeof LoaderCircle>>,
  'size' | 'width' | 'height'
> & {
  size?: keyof typeof sizes;
  width?: never;
  height?: never;
};

export const Spinner = memo(function Spinner({
  size = 'default',
  'aria-label': label,
  ...props
}: SpinnerProps) {
  return (
    <LoaderCircle
      {...props}
      data-slot="spinner"
      className="shrink-0 motion-safe:animate-spin motion-safe:[animation-duration:var(--baton-duration-ambient)] motion-reduce:bg-current motion-reduce:[clip-path:circle(20%)] motion-reduce:[&>*]:opacity-0"
      size={sizes[size]}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
    />
  );
});
