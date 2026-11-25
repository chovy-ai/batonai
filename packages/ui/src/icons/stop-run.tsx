import { CircleNotch, StopCircle } from '@phosphor-icons/react';
import { type ComponentProps, memo } from 'react';

type StopRunProps = Pick<ComponentProps<typeof StopCircle>, 'size' | 'aria-hidden' | 'aria-label'>;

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
      <StopCircle size={size} weight="duotone" aria-hidden="true" />
      <CircleNotch
        size={size}
        className="absolute inset-0 scale-110 motion-safe:animate-spin"
        aria-hidden="true"
      />
    </span>
  );
});
