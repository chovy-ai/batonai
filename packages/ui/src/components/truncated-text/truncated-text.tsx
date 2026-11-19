import { memo, useLayoutEffect, useRef, useState } from 'react';
import { EMPTY_VALUE } from '../../format';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Tooltip } from '../tooltip/tooltip';

export interface TruncatedTextProps {
  text: string | null | undefined;
  fallback?: string;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  focusable?: boolean;
}

export const TruncatedText = memo(function TruncatedText({
  text,
  fallback = EMPTY_VALUE,
  tooltipSide = 'top',
  focusable = true,
}: TruncatedTextProps) {
  const elementRef = useRef<HTMLElement | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [open, setOpen] = useState(false);

  const measure = usePersistCallback(() => {
    const element = elementRef.current;
    if (!element || element.clientWidth === 0) {
      return;
    }
    const next = element.scrollWidth > element.clientWidth;
    setOverflowing(next);
    if (!next) {
      setOpen(false);
    }
  });

  const attachElement = usePersistCallback((node: HTMLElement | null) => {
    elementRef.current = node;
    if (!node) {
      return;
    }
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  });

  useLayoutEffect(() => {
    if (!text) {
      setOverflowing(false);
      setOpen(false);
      return;
    }
    measure();
  }, [text]);

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      setOpen(false);
      return;
    }
    const element = elementRef.current;
    const isTruncated = element ? element.scrollWidth > element.clientWidth : overflowing;
    if (isTruncated) {
      setOverflowing(true);
      setOpen(true);
    }
  });

  if (text == null || text === '') {
    return (
      <span data-slot="truncated-text" className="block min-w-0 truncate text-muted-foreground">
        {fallback}
      </span>
    );
  }

  const trigger =
    overflowing && focusable ? (
      <button
        ref={attachElement}
        type="button"
        data-slot="truncated-text"
        className="block max-w-full min-w-0 cursor-default truncate rounded-xs text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      >
        {text}
      </button>
    ) : (
      <span ref={attachElement} data-slot="truncated-text" className="block min-w-0 truncate">
        {text}
      </span>
    );

  return (
    <Tooltip content={text} side={tooltipSide} open={open} onOpenChange={handleOpenChange}>
      {trigger}
    </Tooltip>
  );
});
