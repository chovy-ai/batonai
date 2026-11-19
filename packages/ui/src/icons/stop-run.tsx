import { CircleStop, LoaderCircle } from 'lucide-react';
import { type ComponentProps, memo } from 'react';

type StopRunProps = Pick<ComponentProps<typeof CircleStop>, 'size' | 'aria-hidden' | 'aria-label'>;

export const StopRun = memo(function StopRun({
  size,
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
      <CircleStop
        size={size}
        className="[&>circle]:opacity-15 [&>rect]:fill-current"
        aria-hidden="true"
      />
      <LoaderCircle
        size={size}
        className="absolute inset-0 scale-110 motion-safe:animate-spin"
        aria-hidden="true"
      />
    </span>
  );
});
