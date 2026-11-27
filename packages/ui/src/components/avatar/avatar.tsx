import { Avatar as Primitive } from 'radix-ui';
import { memo } from 'react';
import { cn } from '../../lib/cn';

const sizes = {
  '2xs': 'size-4 text-[9px] leading-none',
  micro: 'size-4.5 text-task-timer leading-none font-semibold',
  xs: 'size-5 text-micro',
  sm: 'size-6 text-micro',
  default: 'size-8 text-caption',
  lg: 'size-10 text-label',
  detail: 'size-12 text-heading',
  profile: 'size-14 text-display',
  preview: 'size-20 text-display',
};

const squareRadii = {
  '2xs': 'rounded-xs',
  micro: 'rounded-xs',
  xs: 'rounded-sm',
  sm: 'rounded-md',
  default: 'rounded-lg',
  lg: 'rounded-lg',
  detail: 'rounded-lg',
  profile: 'rounded-lg',
  preview: 'rounded-xl',
};

interface AvatarProps {
  name: string;
  src?: string;
  fallback?: string;
  size?: keyof typeof sizes;
  shape?: 'circle' | 'square';
  tone?: 'default' | 'accent';
  decorative?: boolean;
}

export const Avatar = memo(function Avatar({
  name,
  src,
  fallback,
  size = 'default',
  shape = 'circle',
  tone = 'default',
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
      data-shape={shape}
      className={cn(
        'inline-flex shrink-0 overflow-hidden font-medium',
        tone === 'accent'
          ? 'border border-transparent bg-project-badge-1 text-project-badge-1-foreground'
          : 'border border-border bg-secondary text-secondary-foreground',
        shape === 'square' ? squareRadii[size] : 'rounded-full',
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
