import { memo, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ClampedContentProps {
  children: ReactNode;
  height?: 'compact' | 'document' | 'instructions' | 'message';
  expandLabel?: string;
  /** Temporarily exposes all content, independently of the reader's disclosure choice. */
  reveal?: boolean;
}

const collapsedHeight = {
  compact: 'max-h-24',
  document: 'max-h-80',
  instructions: 'max-h-25',
  message: 'max-h-44',
};

export const ClampedContent = memo(function ClampedContent({
  children,
  height = 'compact',
  expandLabel,
  reveal = false,
}: ClampedContentProps) {
  const t = useTranslator(uiMessages);
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [disclosed, setDisclosed] = useState(false);
  const expanded = reveal || disclosed;
  const [overflow, setOverflow] = useState(false);
  const toggle = usePersistCallback(() => setDisclosed((value) => !value));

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
    <div
      data-slot="clamped-content"
      className={cn(
        'relative min-w-0',
        height !== 'message' && 'rounded-xl ring-shadow',
        height === 'instructions' && 'bg-group px-5 py-2.25',
        (height === 'compact' || height === 'document') && 'bg-card px-4 py-3',
      )}
    >
      {height === 'instructions' && (
        <span
          aria-hidden="true"
          className="absolute top-3 bottom-3 left-px w-selection-marker rounded-full bg-accent/45"
        />
      )}
      <div
        id={id}
        ref={viewport}
        className={cn(
          !expanded && 'overflow-clip',
          !expanded && collapsedHeight[height],
          overflow &&
            !expanded &&
            (height === 'instructions' ? 'mask-instructions' : 'mask-b-from-65%'),
        )}
      >
        <div ref={content} inert={overflow && !expanded ? true : undefined}>
          {children}
        </div>
      </div>
      {overflow && !reveal && (
        <div
          className={
            height === 'instructions' ? 'relative top-px mt-4.5 flex h-5 items-start' : 'mt-1'
          }
        >
          <Button
            variant="link"
            size={height === 'instructions' ? 'instructions-toggle' : 'inline'}
            aria-expanded={expanded}
            aria-controls={id}
            onClick={toggle}
          >
            {expanded ? t('collapse') : (expandLabel ?? t('viewDetails'))}
            {height === 'instructions' && (
              <ChevronDown className={expanded ? 'rotate-180' : undefined} />
            )}
          </Button>
        </div>
      )}
    </div>
  );
});
