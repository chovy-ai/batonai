import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { ScrollArea } from '../scroll-area/scroll-area';

export const DialogPanel = memo(function DialogPanel({
  className,
  scrollFade = true,
  ...props
}: ComponentProps<'div'> & { scrollFade?: boolean }) {
  return (
    <ScrollArea scrollFade={scrollFade}>
      <div
        className={cn(
          'space-y-4 p-6 in-[[data-slot=dialog-popup]:has([data-slot=dialog-header])]:pt-1 in-[[data-slot=dialog-popup]:has([data-slot=dialog-footer]:not(.border-t))]:pb-1',
          className,
        )}
        data-slot="dialog-panel"
        {...props}
      />
    </ScrollArea>
  );
});
