import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { type ApprovalTextPart, splitApprovalText } from './approval-text-parts';

export interface ApprovalTextProps {
  readonly text: string;
  readonly label?: string;
  readonly className?: string;
}

function renderParts(parts: readonly ApprovalTextPart[]) {
  return parts.map((part, index) =>
    part.named ? (
      <span
        key={`${index}:${part.text}`}
        data-approval-control="true"
        className="rounded-xs bg-warning-surface px-0.5 text-warning-foreground"
      >
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}

function useOverflowMeasure(
  ref: React.RefObject<HTMLElement | null>,
  scrollToEnd = false,
): boolean {
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) {
      return;
    }
    if (scrollToEnd) {
      box.scrollTop = box.scrollHeight;
    }
    const measure = () => {
      const next = box.scrollHeight > box.clientHeight + 1;
      if (next) {
        box.setAttribute('tabindex', '0');
      } else {
        box.removeAttribute('tabindex');
      }
      setClipped((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [ref, scrollToEnd]);

  return clipped;
}

export const ApprovalText = memo(function ApprovalText({
  text,
  label,
  className,
}: ApprovalTextProps) {
  const { parts, tail, hiddenLength } = useMemo(() => splitApprovalText(text), [text]);
  const headRef = useRef<HTMLElement | null>(null);
  const tailRef = useRef<HTMLElement | null>(null);
  const isTruncated = hiddenLength > 0;
  const headClipped = useOverflowMeasure(headRef, false);
  const tailClipped = useOverflowMeasure(tailRef, isTruncated);

  const codeClass = cn(
    'block max-h-40 min-w-0 overflow-auto whitespace-pre-wrap wrap-anywhere font-mono text-xs leading-5 text-foreground select-text [scrollbar-width:thin] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70',
    className,
  );

  return (
    <section
      data-slot="approval-text"
      aria-label={label}
      className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-background px-2.5 py-2"
    >
      <code
        ref={headRef}
        data-approval-detail={isTruncated ? 'cut' : 'complete'}
        className={codeClass}
      >
        {renderParts(parts)}
      </code>
      {isTruncated ? (
        <>
          <span className="block font-sans text-xs text-warning-foreground">
            {`… ${hiddenLength.toLocaleString()} characters in the middle are not shown. The text ends with:`}
          </span>
          <code ref={tailRef} data-approval-detail="end" className={codeClass}>
            {renderParts(tail)}
          </code>
          {headClipped || tailClipped ? (
            <span className="block font-sans text-xs text-warning-foreground">
              Scroll each part to read all of it.
            </span>
          ) : null}
        </>
      ) : headClipped ? (
        <span className="block font-sans text-xs text-warning-foreground">
          Scroll to read all of it.
        </span>
      ) : null}
    </section>
  );
});
