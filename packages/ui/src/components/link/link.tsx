import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

type LinkProps = ComponentProps<'a'> & {
  href: string;
  variant?: 'default' | 'unstyled';
};

export const Link = memo(function Link({
  className,
  rel,
  target,
  variant = 'default',
  ...props
}: LinkProps) {
  return (
    <a
      data-slot="link"
      {...props}
      target={target}
      rel={rel ?? (target === '_blank' ? 'noreferrer' : undefined)}
      className={
        variant === 'unstyled'
          ? className
          : cn(
              'text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring',
              className,
            )
      }
    />
  );
});
