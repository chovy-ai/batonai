import { ScrollArea as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode, type Ref } from 'react';

interface ScrollAreaProps {
  children: ReactNode;
  label: string;
  direction?: 'vertical' | 'horizontal' | 'both';
  behavior?: 'scroll' | 'auto' | 'always';
  viewportRef?: Ref<HTMLDivElement>;
  onScroll?: ComponentProps<'div'>['onScroll'];
  onWheel?: ComponentProps<'div'>['onWheel'];
  onKeyDown?: ComponentProps<'div'>['onKeyDown'];
}

const scrollbar = 'flex touch-none select-none';
const thumb =
  'relative flex-1 rounded-full bg-(--baton-scrollbar-thumb) bg-clip-content hover:bg-(--baton-scrollbar-thumb-hover) forced-colors:bg-[CanvasText] forced-colors:hover:bg-[CanvasText]';

export const ScrollArea = memo(function ScrollArea({
  children,
  label,
  direction = 'vertical',
  behavior = 'scroll',
  viewportRef,
  onScroll,
  onWheel,
  onKeyDown,
}: ScrollAreaProps) {
  return (
    <Primitive.Root
      type={behavior}
      data-slot="scroll-area"
      className="relative size-full overflow-hidden"
    >
      <Primitive.Viewport
        ref={viewportRef}
        onScroll={onScroll}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="size-full overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {children}
      </Primitive.Viewport>
      {direction !== 'horizontal' && (
        <Primitive.Scrollbar
          orientation="vertical"
          className={`${scrollbar} w-[max(8px,var(--baton-scrollbar-size))] py-0.5`}
        >
          <Primitive.Thumb data-slot="scroll-area-thumb" className={`${thumb} px-0.5`} />
        </Primitive.Scrollbar>
      )}
      {direction !== 'vertical' && (
        <Primitive.Scrollbar
          orientation="horizontal"
          className={`${scrollbar} h-[max(8px,var(--baton-scrollbar-size))] flex-col px-0.5`}
        >
          <Primitive.Thumb data-slot="scroll-area-thumb" className={`${thumb} py-0.5`} />
        </Primitive.Scrollbar>
      )}
      <Primitive.Corner />
    </Primitive.Root>
  );
});
