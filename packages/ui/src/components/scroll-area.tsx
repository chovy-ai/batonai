import { ScrollArea as Primitive } from 'radix-ui';
import { memo, type ReactNode } from 'react';

interface ScrollAreaProps {
  children: ReactNode;
  label: string;
  direction?: 'vertical' | 'horizontal' | 'both';
  behavior?: 'auto' | 'always';
}

const scrollbar =
  'flex touch-none select-none bg-muted p-0.5 data-[orientation=horizontal]:h-2 data-[orientation=horizontal]:flex-col data-[orientation=vertical]:w-2';
const thumb = 'relative flex-1 rounded-full bg-muted-foreground/55';

export const ScrollArea = memo(function ScrollArea({
  children,
  label,
  direction = 'vertical',
  behavior = 'auto',
}: ScrollAreaProps) {
  return (
    <Primitive.Root
      type={behavior}
      data-slot="scroll-area"
      className="relative size-full overflow-hidden"
    >
      <Primitive.Viewport
        role="region"
        aria-label={label}
        tabIndex={0}
        className="size-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {children}
      </Primitive.Viewport>
      {direction !== 'horizontal' && (
        <Primitive.Scrollbar orientation="vertical" className={scrollbar}>
          <Primitive.Thumb className={thumb} />
        </Primitive.Scrollbar>
      )}
      {direction !== 'vertical' && (
        <Primitive.Scrollbar orientation="horizontal" className={scrollbar}>
          <Primitive.Thumb className={thumb} />
        </Primitive.Scrollbar>
      )}
      <Primitive.Corner className="bg-muted" />
    </Primitive.Root>
  );
});
