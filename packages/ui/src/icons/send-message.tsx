import { type ComponentProps, memo } from 'react';
import { cn } from '../lib/cn';

interface SendMessageProps extends ComponentProps<'svg'> {
  size?: number | string;
}

export const SendMessage = memo(function SendMessage({
  size = 24,
  className,
  ...props
}: SendMessageProps) {
  return (
    <svg
      {...props}
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      data-icon="send-message"
      className={cn('shrink-0', className)}
    >
      <circle cx="12" cy="12" r="12" fill="var(--baton-action-fill)" />
      <path
        d="M8 12l4-4 4 4M12 8v8"
        stroke="var(--baton-action-text)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});
