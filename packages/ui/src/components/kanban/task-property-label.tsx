import { memo, type ReactNode, useMemo } from 'react';
import { taskTextWidth } from './task-text-width';

/** The creation toolbar reserves 16px for each marker, including 14px glyphs. */
export const TaskPropertyLabel = memo(function TaskPropertyLabel({
  label,
  icon,
}: {
  readonly label: string;
  readonly icon: ReactNode;
}) {
  const dimensions = useMemo(
    () => ({ minWidth: Math.min(144, taskTextWidth(label, 12.5)) }),
    [label],
  );
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden="true" className="flex size-4 shrink-0 items-center [&_svg]:size-3.5">
        {icon}
      </span>
      <span className="max-w-36 truncate text-left" style={dimensions}>
        {label}
      </span>
    </span>
  );
});
