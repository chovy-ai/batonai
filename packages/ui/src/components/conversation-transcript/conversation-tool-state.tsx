import type { ReactNode } from 'react';
import { CircleDashed, CircleX, Settings, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import type { ConversationToolDetailsProps } from './conversation-tool-details';

type Status = ConversationToolDetailsProps['status'];
export function toolStateClass(
  reasoning: boolean,
  running: boolean,
  failed: boolean,
  status: Status,
) {
  return cn(
    'baton-conversation min-w-0',
    !reasoning && '[&_[data-slot=collapsible-content]]:pb-0',
    reasoning && !running && '[&_[data-slot=collapsible-title]]:text-muted-foreground',
    running && '[&_[data-slot=collapsible-icon]]:text-info-foreground',
    failed &&
      '[&_[data-slot=collapsible-icon]]:text-destructive [&_[data-slot=collapsible-summary]]:rounded-sm [&_[data-slot=collapsible-summary]]:bg-destructive-muted [&_[data-slot=collapsible-summary]]:px-1.75 [&_[data-slot=collapsible-summary]]:text-stream-badge [&_[data-slot=collapsible-summary]]:font-semibold',
    (status === 'declined' || status === 'cancelled') &&
      '[&_[data-slot=collapsible-title]]:font-normal [&_[data-slot=collapsible-title]]:text-muted-foreground [&_[data-slot=collapsible-summary]]:w-17.5 [&_[data-slot=collapsible-summary]]:h-4.5 [&_[data-slot=collapsible-summary]]:rounded-sm [&_[data-slot=collapsible-summary]]:text-center [&_[data-slot=collapsible-summary]]:text-stream-badge [&_[data-slot=collapsible-summary]]:font-semibold',
    status === 'declined' &&
      '[&_[data-slot=collapsible-icon]]:text-warning-foreground [&_[data-slot=collapsible-summary]]:bg-warning [&_[data-slot=collapsible-summary]_*]:text-warning-foreground',
    status === 'cancelled' && '[&_[data-slot=collapsible-summary]]:bg-code-header',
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
