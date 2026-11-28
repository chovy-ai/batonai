import { memo, type ReactNode } from 'react';
import { ArrowUpRight } from '../../icons';
import { cn } from '../../lib/cn';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Button } from '../button/button';

export interface ConversationSubagentBarProps {
  readonly icon: ReactNode;
  readonly model: string;
  readonly effort?: string;
  readonly status: string;
  readonly working?: boolean;
  readonly parentLabel: string;
  readonly onOpenParent: () => void;
}

/** Read-only session inspections expose their configuration and a route to the parent. */
export const ConversationSubagentBar = memo(function ConversationSubagentBar({
  icon,
  model,
  effort,
  status,
  working,
  parentLabel,
  onOpenParent,
}: ConversationSubagentBarProps) {
  return (
    <div
      data-slot="conversation-subagent-bar"
      className="baton-conversation flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl bg-composer ps-3.5 pe-3 ring-shadow-control"
    >
      <span
        className="flex size-4 shrink-0 items-center justify-center [&_svg]:size-4 [&_img]:size-4"
        aria-hidden="true"
      >
        {icon}
      </span>
      <span
        data-slot="conversation-subagent-model"
        style={{ minWidth: `min(${streamTextAdvance(model, 13, 600)}px, 40%)` }}
        className="w-max min-w-0 max-w-[40%] shrink-0 question-heading-baseline truncate text-label font-semibold"
      >
        {model}
      </span>
      <span className="-ms-0.5 flex min-w-0 items-center gap-1.75 text-caption text-muted-foreground">
        {effort && (
          <>
            <span className="shrink-0 -translate-y-[0.4px]">{effort}</span>
            <span aria-hidden="true" className="-translate-y-[0.4px] text-faint-foreground">
              ·
            </span>
          </>
        )}
        <span
          className={cn(
            'truncate -translate-y-[0.4px]',
            working && '-translate-y-[1.4px] font-medium text-info-foreground',
          )}
        >
          {status}
        </span>
      </span>
      <span
        style={{ width: Math.round(streamTextAdvance(parentLabel, 12.5, 500) + 40) }}
        className="ms-auto shrink-0 [&>button]:w-full [&>button]:h-7 [&>button]:gap-1.5 [&>button]:px-2.5 [&>button]:text-stream-action"
      >
        <Button size="xs" variant="outline" onClick={onOpenParent}>
          <ArrowUpRight size={14} className="-scale-x-100" aria-hidden="true" />
          <span className="-translate-y-[1.2px]">{parentLabel}</span>
        </Button>
      </span>
    </div>
  );
});
