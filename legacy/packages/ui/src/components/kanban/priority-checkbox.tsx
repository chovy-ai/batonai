import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Checkbox } from '../checkbox/checkbox';

export interface PriorityCheckboxProps {
  readonly priority: ReactNode;
  readonly checked: boolean;
  readonly label: string;
  readonly onCheckedChange?: (checked: boolean) => void;
}

/** Equal-size overlaid controls preserve the row's geometry on hover and keyboard focus. */
export const PriorityCheckbox = memo(function PriorityCheckbox({
  priority,
  checked,
  label,
  onCheckedChange,
}: PriorityCheckboxProps) {
  const change = usePersistCallback((value: boolean | 'indeterminate') =>
    onCheckedChange?.(value === true),
  );
  return (
    <span className="group/priority relative flex size-4 shrink-0 items-center justify-center">
      <span
        className={cn(
          'motion-safe:transition-opacity motion-safe:duration-(--baton-duration-overlay) pointer-events-none flex size-4 items-center justify-center',
          onCheckedChange && 'group-hover/subissue:opacity-0 group-focus-within/subissue:opacity-0',
        )}
      >
        {priority}
      </span>
      {onCheckedChange && (
        <span className="motion-safe:transition-opacity motion-safe:duration-(--baton-duration-overlay) absolute inset-0 opacity-0 group-hover/subissue:opacity-100 group-focus-within/subissue:opacity-100 [&_[data-state=unchecked]]:bg-card [&_[data-state=unchecked]]:ring-shadow-task-checkbox">
          <Checkbox checked={checked} onCheckedChange={change} aria-label={label} />
        </span>
      )}
    </span>
  );
});
