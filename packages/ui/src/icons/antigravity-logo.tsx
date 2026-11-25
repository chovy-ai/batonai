import { type ComponentProps, memo } from 'react';
import { cn } from '../lib/cn';

interface AntigravityLogoProps extends ComponentProps<'svg'> {
  size?: number | string;
}

export const AntigravityLogo = memo(function AntigravityLogo({
  size = 24,
  className,
  ...props
}: AntigravityLogoProps) {
  return (
    <svg
      {...props}
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      data-icon="antigravity-logo"
      className={cn('shrink-0', className)}
    >
      <path
        d="M5.2 19.2C7.4 12.6 9.5 6.4 12 4.6C14.5 6.4 16.6 12.6 18.8 19.2C17.2 18.2 15.6 16.2 14.3 14.3C13.5 13.1 12.8 12.2 12 12.2C11.2 12.2 10.5 13.1 9.7 14.3C8.4 16.2 6.8 18.2 5.2 19.2Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.2" r="1.25" fill="currentColor" />
    </svg>
  );
});
