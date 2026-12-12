import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { AnimatedHeight } from '../animated-height/animated-height';
import { ScrollArea } from '../scroll-area/scroll-area';

export const WizardPanel = memo(function WizardPanel({
  children,
  holdHeight = false,
  className,
}: {
  readonly children: ReactNode;
  readonly holdHeight?: boolean;
  readonly className?: string;
}) {
  return (
    <div
      data-slot="dialog-panel"
      className="flex min-h-0 min-w-0 flex-col bg-background/80 ring-1 ring-scrim/5 dark:bg-on-solid/2 dark:ring-on-solid/5"
    >
      <ScrollArea observeContent>
        <div className={cn('px-6 py-5', className)}>
          <AnimatedHeight holdHeight={holdHeight}>{children}</AnimatedHeight>
        </div>
      </ScrollArea>
    </div>
  );
});
