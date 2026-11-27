import { memo } from 'react';

export interface DraftDotProps {
  readonly visible: boolean;
  readonly label: string;
}

/** A 6px status dot anchored to its relative action wrapper without changing its width. */
export const DraftDot = memo(function DraftDot({ visible, label }: DraftDotProps) {
  return visible ? (
    <span
      role="status"
      aria-label={label}
      data-slot="draft-dot"
      className="pointer-events-none absolute -right-px -top-px size-1.5 rounded-full bg-accent ring-shadow-draft"
    />
  ) : null;
});
