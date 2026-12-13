import { type ComponentProps, memo, useLayoutEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { observeResize } from '../../lib/observe-resize';
import { detectTextDirection, snapToGraphemeStart } from './middle-truncate-shared';
import { splitForMiddleTruncate } from './split-for-middle-truncate';

export const MiddleTruncate = memo(function MiddleTruncate({
  value,
  tail,
  showTitle = true,
  variant = 'default',
  className,
  ...props
}: Omit<ComponentProps<'span'>, 'children'> & {
  value: string;
  tail?: number;
  showTitle?: boolean;
  variant?: 'default' | 'cap-aligned';
}) {
  const direction = detectTextDirection(value);
  // A head/tail split lays out left to right, so right-to-left text keeps one end-cut span.
  const raw = direction === 'rtl' ? null : splitForMiddleTruncate(value, tail);
  const split = raw && collapseSegments(raw);
  const headRef = useRef<HTMLSpanElement>(null);
  const head = split?.head;
  useLayoutEffect(() => {
    const element = headRef.current;
    // A new head can keep the same box size, so refit here, not only on resize.
    if (!element || head === undefined) {
      return;
    }
    scheduleFit(element);
    return observeResize(element, () => scheduleFit(element));
  }, [head]);
  return (
    <span
      {...(showTitle ? { title: value } : {})}
      className={cn(
        'inline-flex min-w-0 max-w-full overflow-hidden whitespace-nowrap',
        variant === 'cap-aligned' &&
          // Padding keeps descenders inside the box, so the cut does not clip them.
          'overflow-x-clip overflow-y-visible [&>span]:[text-box:trim-both_cap_alphabetic] [&>span]:-mb-1 [&>span]:pb-1 [&>span]:overflow-x-clip [&>span]:overflow-y-visible',
        className,
      )}
      {...props}
    >
      {split ? (
        <>
          {/* The tail carries the ellipsis so it sits flush; a CSS ellipsis leaves a ragged gap. */}
          <span ref={headRef} className="peer min-w-0 overflow-hidden whitespace-pre">
            {split.head}
          </span>
          <span className="shrink-0 whitespace-pre peer-data-overflow:before:content-['…']">
            {split.tail}
          </span>
        </>
      ) : (
        // Keyed so React does not reuse the head node and its imperative clip.
        <span key="whole" className="min-w-0 truncate" dir={direction}>
          {value}
        </span>
      )}
    </span>
  );
});

const pendingFits = new Set<HTMLElement>();

function scheduleFit(head: HTMLElement) {
  if (pendingFits.size === 0) {
    queueMicrotask(fitPendingHeads);
  }
  pendingFits.add(head);
}

function fitPendingHeads() {
  const heads = [...pendingFits].filter((head) => head.isConnected);
  pendingFits.clear();
  for (const head of heads) {
    head.removeAttribute('data-overflow');
  }
  const overflowing = heads.map(
    (head) => head.scrollWidth > head.clientWidth && head.firstChild instanceof Text,
  );
  for (const [index, head] of heads.entries()) {
    head.toggleAttribute('data-overflow', overflowing[index]);
  }
  const slacks = heads.map((head, index) => (overflowing[index] ? measureSlack(head) : 0));
  for (const [index, head] of heads.entries()) {
    const slack = slacks[index] ?? 0;
    head.style.clipPath = slack > 0 ? `inset(-0.25em ${slack}px -0.25em 0)` : '';
    const tail = head.nextElementSibling;
    if (tail instanceof HTMLElement) {
      tail.style.translate = slack > 0 ? `-${slack}px 0` : '';
    }
  }
}

function measureSlack(head: HTMLElement) {
  const text = head.firstChild as Text;
  const range = document.createRange();
  // Range rects are visual, so an opening popup's scale shrinks them; measure in that
  // space and convert the slack back to layout pixels, since the scale ends without a resize.
  const { left, width } = head.getBoundingClientRect();
  const scale = width / head.clientWidth;
  if (!(scale > 0)) {
    return 0;
  }
  const widthTo = (end: number) => {
    range.setStart(text, 0);
    range.setEnd(text, end);
    return range.getBoundingClientRect().right - left;
  };
  let fits = 0;
  let over = text.length;
  while (over - fits > 1) {
    const mid = (fits + over) >> 1;
    if (widthTo(mid) <= width) {
      fits = mid;
    } else {
      over = mid;
    }
  }
  fits = snapToGraphemeStart(text.data, fits);
  return Math.max(0, width - widthTo(fits)) / scale;
}

function collapseSegments(split: { head: string; tail: string }) {
  const collapse = (text: string) => text.replace(/[ \t\n\r\f]+/g, ' ');
  const head = collapse(split.head).replace(/^ /, '');
  const tail = collapse(split.tail).replace(/ $/, '');
  return { head, tail: head.endsWith(' ') ? tail.replace(/^ /, '') : tail };
}
