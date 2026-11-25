import { type ComponentProps, memo } from 'react';
import { cn } from '../lib/cn';

interface BatonMarkProps extends ComponentProps<'svg'> {
  size?: number | string;
}

export const BatonMark = memo(function BatonMark({
  size = 24,
  className,
  ...props
}: BatonMarkProps) {
  return (
    <svg
      {...props}
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      data-icon="baton-mark"
      className={cn('shrink-0', className)}
    >
      <path d="M5 19L17.4 6.6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M4.2 13.4C7 8.2 11.6 6.2 17 6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.58"
      />
      <path
        d="M17.5 3.6L18.2 5.9L20.5 6.6L18.2 7.3L17.5 9.6L16.8 7.3L14.5 6.6L16.8 5.9Z"
        fill="currentColor"
      />
    </svg>
  );
});
