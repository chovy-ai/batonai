import { memo, type ReactNode } from 'react';

export interface CreateRunHintProps {
  readonly visible: boolean;
  readonly icon: ReactNode;
  readonly children: ReactNode;
}

/** Passive pre-trigger feedback. Visibility never moves the property toolbar. */
export const CreateRunHint = memo(function CreateRunHint({
  visible,
  icon,
  children,
}: CreateRunHintProps) {
  return (
    <div
      aria-live="polite"
      data-slot="create-run-hint"
      className="flex h-12 items-center gap-1.75 pt-1 text-task-property text-muted-foreground"
    >
      {visible && (
        <>
          {icon}
          <span>{children}</span>
        </>
      )}
    </div>
  );
});
