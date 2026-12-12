import { memo, useEffect, useMemo, useRef } from 'react';
import { cn } from '../../lib/cn';
import { ScrollArea } from '../scroll-area/scroll-area';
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

export const ApprovalText = memo(function ApprovalText({
  text,
  label,
  className,
}: ApprovalTextProps) {
  const { parts, tail, hiddenLength } = useMemo(() => splitApprovalText(text), [text]);
  const tailRef = useRef<HTMLElement | null>(null);
  const isTruncated = hiddenLength > 0;

  useEffect(() => {
    if (isTruncated && tailRef.current) {
      const viewport = tailRef.current.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
      if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    }
  }, [isTruncated]);

  const scrollClass = cn('max-h-40 min-w-0 rounded-lg bg-muted/60 dark:bg-input/32', className);
  const codeClass =
    'block min-w-0 whitespace-pre-wrap wrap-anywhere px-2.5 py-2 font-mono text-2xs leading-5 text-foreground select-text';

  return (
    <section data-slot="approval-text" aria-label={label} className="flex min-w-0 flex-col gap-1.5">
      <ScrollArea viewportTabIndex={0} className={scrollClass}>
        <code data-approval-detail={isTruncated ? 'cut' : 'complete'} className={codeClass}>
          {renderParts(parts)}
        </code>
      </ScrollArea>
      {isTruncated ? (
        <>
          <span className="block font-sans text-2xs text-warning-foreground">
            {`… ${hiddenLength.toLocaleString()} characters hidden in the middle. Command ends with:`}
          </span>
          <ScrollArea viewportTabIndex={0} className={scrollClass}>
            <code ref={tailRef} data-approval-detail="end" className={codeClass}>
              {renderParts(tail)}
            </code>
          </ScrollArea>
        </>
      ) : null}
    </section>
  );
});
