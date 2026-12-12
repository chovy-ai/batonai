import {
  type ComponentProps,
  memo,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

interface TableProps extends WithoutStyleOverrides<ComponentProps<'table'>> {
  scroll?: 'horizontal' | 'contained';
  layout?: 'auto' | 'fixed';
  viewportRef?: RefObject<HTMLDivElement | null>;
}

export const Table = memo(function Table({
  scroll = 'horizontal',
  layout = 'auto',
  viewportRef,
  ...props
}: TableProps) {
  const localViewport = useRef<HTMLDivElement>(null);
  const scrollRef = viewportRef ?? localViewport;
  const [overflows, setOverflows] = useState(false);
  const label = props['aria-label'];
  const labelledBy = props['aria-labelledby'];
  const region =
    overflows && (label || labelledBy)
      ? { role: 'region', 'aria-label': label, 'aria-labelledby': labelledBy }
      : undefined;

  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    const table = viewport?.firstElementChild;
    if (!viewport || !table) {
      return;
    }

    const measure = () =>
      setOverflows(
        viewport.scrollWidth > viewport.clientWidth ||
          (scroll === 'contained' && viewport.scrollHeight > viewport.clientHeight),
      );
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(table);
    return () => observer.disconnect();
  }, [scroll, scrollRef]);

  return (
    <div
      ref={scrollRef}
      {...region}
      tabIndex={overflows ? 0 : undefined}
      className={cn(
        'baton-scrollbar @container relative w-full overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        scroll === 'contained' && 'min-h-0 flex-1 overflow-y-auto overscroll-contain',
      )}
    >
      <table
        {...props}
        data-slot="table"
        className={cn(
          'w-full text-left text-body',
          layout === 'fixed' && '@xl:table-fixed',
          scroll === 'contained' ? 'border-separate border-spacing-0' : 'border-collapse',
        )}
      />
    </div>
  );
});
