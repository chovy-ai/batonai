import type { ReactNode } from 'react';
import { CircleDashed, CircleX, Settings, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import type { ConversationToolDetailsProps } from './conversation-tool-details';

type Status = ConversationToolDetailsProps['status'];
export function commandPreview(command: string | undefined) {
  const trimmed = command?.trim() ?? '';
  const firstBreak = trimmed.indexOf('\n');
  return firstBreak < 0 ? trimmed : `${trimmed.slice(0, firstBreak).trimEnd()}…`;
}

export function toolStateClass(
  reasoning: boolean,
  running: boolean,
  failed: boolean,
  status: Status,
  hasCommand: boolean,
) {
  return cn(
    'baton-conversation min-w-0',
    !reasoning && '[&_[data-slot=collapsible-content]>div>div]:pb-0',
    reasoning && !running && '[&_[data-slot=collapsible-title]]:text-muted-foreground',
    running &&
      '[&_[data-slot=collapsible-icon]]:text-info-foreground [&_[data-slot=collapsible-summary]]:text-info-foreground',
    reasoning && running && '[&_[data-slot=collapsible-subtitle]]:ml-0',
    failed &&
      hasCommand &&
      '[&_[data-slot=collapsible-icon]]:text-destructive [&_[data-slot=collapsible-summary]]:rounded-sm [&_[data-slot=collapsible-summary]]:bg-destructive-muted [&_[data-slot=collapsible-summary]]:text-destructive [&_[data-slot=collapsible-summary]]:px-1.75 [&_[data-slot=collapsible-summary]]:text-stream-timestamp [&_[data-slot=collapsible-summary]]:font-normal',
    failed &&
      !hasCommand &&
      '[&_[data-slot=collapsible-icon]]:text-destructive [&_[data-slot=collapsible-summary]]:text-destructive [&_[data-slot=collapsible-summary]]:font-normal [&_[data-slot=collapsible-subtitle]]:ml-0',
    (status === 'declined' || status === 'cancelled') &&
      '[&_[data-slot=collapsible-title]]:font-normal [&_[data-slot=collapsible-title]]:text-muted-foreground [&_[data-slot=collapsible-summary]]:min-w-19.5 [&_[data-slot=collapsible-summary-text]]:-translate-y-[0.2px] [&_[data-slot=collapsible-summary]]:h-5.5 [&_[data-slot=collapsible-summary]]:leading-5.5 [&_[data-slot=collapsible-summary]]:rounded-sm [&_[data-slot=collapsible-summary]]:text-center [&_[data-slot=collapsible-summary]]:text-stream-timestamp [&_[data-slot=collapsible-summary]]:font-normal',
    status === 'declined' &&
      '[&_[data-slot=collapsible-icon]]:text-warning-foreground [&_[data-slot=collapsible-summary]]:bg-warning [&_[data-slot=collapsible-summary]]:text-warning-foreground',
    status === 'cancelled' &&
      '[&_[data-slot=collapsible-summary]]:min-w-20.5 [&_[data-slot=collapsible-summary]]:bg-code-header [&_[data-slot=collapsible-summary]]:text-muted-foreground',
  );
}

export function toolStateIcon(status: Status, icon: ReactNode, hasCommand: boolean) {
  if (status === 'declined') {
    return <CircleX />;
  }
  if (status === 'cancelled') {
    return <CircleDashed />;
  }
  return icon ?? (hasCommand ? <Terminal /> : <Settings />);
}
export function thoughtPreview(detail: ReactNode, truncated: boolean) {
  return truncated && typeof detail === 'string' && !detail.endsWith('…') ? `${detail}…` : detail;
}
