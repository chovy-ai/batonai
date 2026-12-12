import { type AnchorHTMLAttributes, memo } from 'react';
import { cn } from '../../lib/cn';

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement>;

export const Link = memo(function Link({ className, rel, target, ...props }: LinkProps) {
  const safeRel = target === '_blank' ? (rel ?? 'noopener noreferrer') : rel;
  return (
    <a
      data-slot="link"
      target={target}
      rel={safeRel}
      className={cn(
        'rounded-xs text-primary underline decoration-primary/40 underline-offset-2 outline-none transition-colors hover:decoration-primary focus-visible:outline-2 focus-visible:outline-ring',
        className,
      )}
      {...props}
    />
  );
});
