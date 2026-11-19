import { Avatar as Primitive } from 'radix-ui';
import { memo } from 'react';
import { cn } from '../lib/cn';

const sizes = {
  sm: 'size-6 text-micro',
  default: 'size-8 text-caption',
  lg: 'size-10 text-label',
};

interface AvatarProps {
  name: string;
  src?: string;
  fallback?: string;
  size?: keyof typeof sizes;
  decorative?: boolean;
}

export const Avatar = memo(function Avatar({
  name,
  src,
  fallback,
  size = 'default',
  decorative,
}: AvatarProps) {
  const initials = name.trim().split(/\s+/u);
  const display =
    fallback ??
    (initials.length > 1
      ? initials
          .slice(0, 2)
          .map((part) => Array.from(part)[0])
          .join('')
      : Array.from(initials[0] ?? '')
          .slice(0, 2)
          .join(''));

  return (
    <Primitive.Root
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      data-slot="avatar"
      className={cn(
        'inline-flex shrink-0 overflow-hidden rounded-full border border-border bg-secondary font-medium text-secondary-foreground',
        sizes[size],
      )}
    >
      {src && <Primitive.Image src={src} alt="" className="size-full object-cover" />}
      <Primitive.Fallback aria-hidden="true" className="m-auto uppercase">
        {display || '—'}
      </Primitive.Fallback>
    </Primitive.Root>
  );
});
