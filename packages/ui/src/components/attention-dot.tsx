import { memo } from 'react';

/** The containing control describes why it needs attention. */
export const AttentionDot = memo(function AttentionDot() {
  return (
    <span
      aria-hidden="true"
      data-slot="attention-dot"
      className="inline-block size-1.5 shrink-0 rounded-full bg-warning-foreground"
    />
  );
});
