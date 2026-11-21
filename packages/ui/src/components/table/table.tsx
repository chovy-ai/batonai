import { type ComponentProps, memo, useLayoutEffect, useRef, useState } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type TableProps = WithoutStyleOverrides<ComponentProps<'table'>>;

export const Table = memo(function Table(props: TableProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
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

    const measure = () => setOverflows(viewport.scrollWidth > viewport.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={scrollRef}
      {...region}
      tabIndex={overflows ? 0 : undefined}
      className="baton-scrollbar @container relative w-full overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <table {...props} data-slot="table" className="w-full border-collapse text-left text-body" />
    </div>
  );
});
