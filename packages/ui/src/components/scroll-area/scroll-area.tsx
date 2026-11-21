import { ScrollArea as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode, type Ref } from 'react';

interface ScrollAreaProps {
  children: ReactNode;
  label: string;
  direction?: 'vertical' | 'horizontal' | 'both';
  behavior?: 'scroll' | 'auto' | 'always';
  viewportRef?: Ref<HTMLDivElement>;
  onScroll?: ComponentProps<'div'>['onScroll'];
}

const scrollbar =
  'flex touch-none select-none p-0.5 data-[orientation=horizontal]:h-(--baton-scrollbar-size) data-[orientation=horizontal]:flex-col data-[orientation=vertical]:w-(--baton-scrollbar-size)';
const thumb =
  'relative flex-1 rounded-full bg-(--baton-scrollbar-thumb) hover:bg-(--baton-scrollbar-thumb-hover)';

export const ScrollArea = memo(function ScrollArea({
  children,
  label,
  direction = 'vertical',
  behavior = 'scroll',
  viewportRef,
  onScroll,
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
        role="region"
        aria-label={label}
        tabIndex={0}
        className="size-full overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {children}
      </Primitive.Viewport>
      {direction !== 'horizontal' && (
        <Primitive.Scrollbar orientation="vertical" className={scrollbar}>
          <Primitive.Thumb data-slot="scroll-area-thumb" className={thumb} />
        </Primitive.Scrollbar>
      )}
      {direction !== 'vertical' && (
        <Primitive.Scrollbar orientation="horizontal" className={scrollbar}>
          <Primitive.Thumb data-slot="scroll-area-thumb" className={thumb} />
        </Primitive.Scrollbar>
      )}
      <Primitive.Corner />
    </Primitive.Root>
  );
});
