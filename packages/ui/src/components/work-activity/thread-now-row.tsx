import { memo } from 'react';
import { MessageCircleQuestion, ShieldQuestion, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import { InlineButton } from '../button/inline-button';

export interface ThreadNowWaitingSubtask {
  readonly taskId: string;
  readonly title: string;
  readonly kind: 'approval' | 'question';
  readonly actionLabel: string;
  readonly onAction: () => void;
}

export interface ThreadNowBackgroundWork {
  readonly count: number;
  readonly label: string;
  readonly stopLabel: string;
  readonly onStop: () => void;
}

export interface ThreadNowRowProps {
  readonly waitingSubtask?: ThreadNowWaitingSubtask;
  readonly backgroundWork?: ThreadNowBackgroundWork;
  readonly className?: string;
}

const LINE_CLASS =
  'mx-auto flex w-full min-w-0 max-w-(--baton-chat-content-max-width) items-baseline gap-1.5 px-1 pb-2 text-xs text-muted-foreground transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none [&_svg]:size-3.5 [&_svg]:shrink-0';

export const ThreadNowRow = memo(function ThreadNowRow({
  waitingSubtask,
  backgroundWork,
  className,
}: ThreadNowRowProps) {
  if (!waitingSubtask && (!backgroundWork || backgroundWork.count <= 0)) {
    return null;
  }

  return (
    <div data-slot="thread-now-row" className={cn('flex min-w-0 flex-col', className)}>
      {waitingSubtask ? (
        <div role="alert" data-thread-now-line="waiting" className={LINE_CLASS}>
          <span
            aria-hidden
            className="flex size-3.5 shrink-0 self-center items-center justify-center text-warning"
          >
            {waitingSubtask.kind === 'approval' ? <ShieldQuestion /> : <MessageCircleQuestion />}
          </span>
          <span className="min-w-0 flex-1 truncate text-foreground">{waitingSubtask.title}</span>
          <span className="ms-1.5 flex shrink-0 items-baseline gap-2.5">
            <InlineButton onClick={waitingSubtask.onAction}>
              {waitingSubtask.actionLabel}
            </InlineButton>
          </span>
        </div>
      ) : null}

      {backgroundWork && backgroundWork.count > 0 ? (
        <div role="status" data-thread-now-line="background" className={LINE_CLASS}>
          <span
            aria-hidden
            className="flex size-3.5 shrink-0 self-center items-center justify-center text-info"
          >
            <Terminal />
          </span>
          <span className="min-w-0 flex-1 truncate">{backgroundWork.label}</span>
          <span className="ms-1.5 flex shrink-0 items-baseline gap-2.5">
            <InlineButton onClick={backgroundWork.onStop}>{backgroundWork.stopLabel}</InlineButton>
          </span>
        </div>
      ) : null}
    </div>
  );
});
