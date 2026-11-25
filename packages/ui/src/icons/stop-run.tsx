import { type AriaAttributes, memo } from 'react';
import { LoaderCircle } from './sets/status';

interface StopRunProps extends Pick<AriaAttributes, 'aria-hidden' | 'aria-label'> {
  readonly size?: number | string;
}

export const StopRun = memo(function StopRun({
  size = 24,
  'aria-hidden': hidden,
  'aria-label': label,
}: StopRunProps) {
  return (
    <span
      className="relative inline-grid shrink-0"
      role="img"
      aria-label={label}
      aria-hidden={hidden ?? !label}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        data-icon="stop-run"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="12" cy="12" r="9.5" fill="currentColor" fillOpacity={0.14} />
        <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" stroke="none" />
      </svg>
      <LoaderCircle
        size={size}
        className="absolute inset-0 scale-110 motion-safe:animate-spin"
        aria-hidden="true"
      />
    </span>
  );
});
