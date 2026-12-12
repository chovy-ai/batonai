import { memo, useLayoutEffect, useRef, useState } from 'react';

/** One persistent marker follows selection without remounting between rail entries. */
export const IconRailIndicator = memo(function IconRailIndicator() {
  const marker = useRef<HTMLSpanElement>(null);
  const [top, setTop] = useState<number>();
  useLayoutEffect(() => {
    const rail = marker.current?.parentElement;
    if (!rail) {
      return;
    }
    const measure = () => {
      const active = rail.querySelector('[data-slot="icon-rail-item"][data-active]');
      const bounds = active?.getBoundingClientRect();
      setTop(
        bounds
          ? bounds.top - rail.getBoundingClientRect().top + (bounds.height - 20) / 2
          : undefined,
      );
    };
    const resize = new ResizeObserver(measure);
    const selection = new MutationObserver(measure);
    resize.observe(rail);
    selection.observe(rail, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-active'],
    });
    rail.addEventListener('scroll', measure, true);
    measure();
    return () => {
      resize.disconnect();
      selection.disconnect();
      rail.removeEventListener('scroll', measure, true);
    };
  }, []);
  return (
    <span
      ref={marker}
      aria-hidden="true"
      data-slot="icon-rail-indicator"
      className="pointer-events-none absolute start-0.5 top-0 z-10 h-5 w-[2.5px] rounded-full bg-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-micro) motion-safe:ease-micro"
      style={{
        visibility: top === undefined ? 'hidden' : undefined,
        transform: `translateY(${top ?? 0}px)`,
      }}
    />
  );
});
