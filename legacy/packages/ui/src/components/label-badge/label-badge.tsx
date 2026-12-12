import { memo, type ReactNode, useMemo } from 'react';
import { TruncatedText } from '../truncated-text/truncated-text';

// The configuration SVG places badges using these character advances at 14px/500.
// Keep the allocation independent of browser font metrics, with room for the label
// to extend into the nominal 10px gap. Narrow containers still truncate the label.
function labelWidth(label: string): number {
  let advance = 0;
  for (const character of label) {
    if ((character.codePointAt(0) ?? 0) >= 0x2e80) {
      advance += 1.02;
    } else if ('ijlI1.,:;|!·/ '.includes(character)) {
      advance += 0.32;
    } else if ('frt()-'.includes(character)) {
      advance += 0.4;
    } else if ('mwMW@%#&+×"'.includes(character)) {
      advance += 0.84;
    } else if (/[0-9]/.test(character)) {
      advance += 0.62;
    } else if (/[A-Z]/.test(character)) {
      advance += 0.68;
    } else {
      advance += 0.54;
    }
  }
  return Math.ceil(advance * 14 * 1.02) + 10;
}

export interface LabelBadgeProps {
  label: string;
  children: ReactNode;
}

/** A compact configuration label and trailing badge; the badge never shrinks. */
export const LabelBadge = memo(function LabelBadge({ label, children }: LabelBadgeProps) {
  const style = useMemo(() => ({ width: labelWidth(label) }), [label]);
  return (
    <span data-slot="label-badge" className="flex min-w-0 items-center text-body font-medium">
      <span className="min-w-0 shrink pr-1" style={style}>
        <TruncatedText text={label} />
      </span>
      <span className="inline-flex shrink-0">{children}</span>
    </span>
  );
});
