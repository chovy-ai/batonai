import { memo, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ClampedContentProps {
  children: ReactNode;
  height?: 'compact' | 'document';
}

export const ClampedContent = memo(function ClampedContent({
  children,
  height = 'compact',
}: ClampedContentProps) {
  const t = useTranslator(uiMessages);
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const toggle = usePersistCallback(() => setExpanded((value) => !value));

  useLayoutEffect(() => {
    const outer = viewport.current;
    const inner = content.current;
    if (!outer || !inner || expanded) {
      return;
    }
    const measure = () => setOverflow(outer.scrollHeight > outer.clientHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <div data-slot="clamped-content" className="rounded-lg border border-border bg-card px-4 py-3">
      <div
        id={id}
        ref={viewport}
        className={cn(
          !expanded &&
            (height === 'document' ? 'max-h-80 overflow-clip' : 'max-h-24 overflow-clip'),
          overflow && !expanded && 'mask-b-from-65%',
        )}
      >
        <div ref={content} inert={overflow && !expanded ? true : undefined}>
          {children}
        </div>
      </div>
      {overflow && (
        <div className="mt-1">
          <Button
            variant="link"
            size="inline"
            aria-expanded={expanded}
            aria-controls={id}
            onClick={toggle}
          >
            {expanded ? t('collapse') : t('viewDetails')}
          </Button>
        </div>
      )}
    </div>
  );
});
