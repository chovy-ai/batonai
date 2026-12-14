import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { ScrollBar } from './scroll-bar';

const SCROLL_CONTENT_STYLE = { minWidth: 0 } as const;

export const ScrollArea = memo(function ScrollArea({
  className,
  children,
  scrollFade = false,
  scrollFadePadding = true,
  scrollbarGutter = false,
  hideScrollbars = false,
  chainVerticalScroll = false,
  observeContent = false,
  radius = 'inherit',
  viewportTabIndex,
  focusRing = true,
  ...props
}: ScrollAreaPrimitive.Root.Props & {
  scrollFade?: boolean;
  scrollFadePadding?: boolean;
  scrollbarGutter?: boolean;
  hideScrollbars?: boolean;
  chainVerticalScroll?: boolean;
  observeContent?: boolean;
  radius?: 'inherit' | 'none';
  viewportTabIndex?: number;
  /**
   * Off for a pane whose own contents take the keys, where a ring would only outline the
   * whole pane, clipped at its edges. Such a pane is then no Tab stop either, so Tab never
   * lands on something it cannot show; a click still focuses it.
   */
  focusRing?: boolean;
}) {
  return (
    <ScrollAreaPrimitive.Root
      className={cn(
        'relative size-full min-h-0 overflow-hidden',
        radius === 'none' ? 'rounded-none' : 'rounded-(--baton-radius-inherit)',
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        {...(viewportTabIndex === undefined
          ? focusRing
            ? {}
            : { tabIndex: -1 }
          : { tabIndex: viewportTabIndex })}
        className={cn(
          'h-full max-h-[inherit] overflow-auto overscroll-contain rounded-(--baton-radius-inherit) outline-none data-has-overflow-x:overscroll-x-contain',
          focusRing &&
            'transition-shadow focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
          chainVerticalScroll && 'overscroll-y-auto',
          scrollFade &&
            'mask-t-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-y-start)))] mask-b-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-y-end)))] mask-l-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-x-start)))] mask-r-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-x-end)))] focus-visible:mask-none [--fade-size:1.5rem]',
          scrollFade && scrollFadePadding && 'scroll-p-[var(--fade-size)]',
          scrollFade && !scrollFadePadding && 'has-focus-visible:mask-none',
          scrollbarGutter && 'scrollbar-gutter-stable',
          hideScrollbars &&
            '[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        )}
        data-slot="scroll-area-viewport"
      >
        {observeContent ? (
          // Base UI only observes content resizes through Content; minWidth overrides its fit-content default.
          <ScrollAreaPrimitive.Content style={SCROLL_CONTENT_STYLE}>
            {children}
          </ScrollAreaPrimitive.Content>
        ) : (
          children
        )}
      </ScrollAreaPrimitive.Viewport>
      {!hideScrollbars && (
        <>
          <ScrollBar orientation="vertical" />
          <ScrollBar orientation="horizontal" />
          <ScrollAreaPrimitive.Corner data-slot="scroll-area-corner" />
        </>
      )}
    </ScrollAreaPrimitive.Root>
  );
});
