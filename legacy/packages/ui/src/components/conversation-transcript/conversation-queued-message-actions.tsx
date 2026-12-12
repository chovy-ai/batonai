import { memo } from 'react';
import { ArrowUp, Ellipsis, Pencil, X } from '../../icons';
import { Button } from '../button/button';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu';
import type { MenuEntry } from '../menu-items/menu-items';
import { Spinner } from '../spinner/spinner';

export interface ConversationQueuedMessageActionsProps {
  readonly blocked?: boolean;
  readonly switching?: boolean;
  readonly editing?: boolean;
  readonly timestamp?: string;
  readonly labels: {
    send: string;
    edit: string;
    remove: string;
    more: string;
    editing: string;
    cancel: string;
  };
  readonly onSend: () => void;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
  readonly onCancel: () => void;
  readonly menu: readonly MenuEntry[];
}

/** Secondary reorder and side actions stay in the menu; editing keeps only the local cancel action. */
export const ConversationQueuedMessageActions = memo(function ConversationQueuedMessageActions(
  props: ConversationQueuedMessageActionsProps,
) {
  const {
    blocked,
    switching,
    editing,
    timestamp,
    labels,
    onSend,
    onEdit,
    onRemove,
    onCancel,
    menu,
  } = props;
  if (editing) {
    return (
      <>
        {timestamp && <time className="font-mono text-faint-foreground">{timestamp}</time>}
        <span className="font-medium text-foreground">{labels.editing}</span>
        <Button size="inline" variant="ghost" disabled={blocked} onClick={onCancel}>
          {labels.cancel}
        </Button>
      </>
    );
  }
  return (
    <div
      data-switching={switching || undefined}
      className="data-switching:[&>button:first-child]:bg-info data-switching:[&>button:first-child]:ring-shadow-accent data-switching:[&>button:first-child]:opacity-100 data-switching:[&>button:not(:first-child)]:hidden data-switching:[&>button:first-child_span]:text-info-foreground flex shrink-0 items-center gap-2.5 [&>button]:px-0 [&>button:not(:first-child)]:w-3.25 [&>button:nth-child(2)]:ml-0.5 [&_svg]:size-3.25 [&>button:first-child_svg]:size-3"
    >
      <Button
        size="xs"
        variant="ghost"
        disabled={blocked}
        aria-label={labels.send}
        onClick={onSend}
      >
        {switching ? <Spinner size="sm" /> : <ArrowUp strokeWidth={2.2} aria-hidden="true" />}
        <span className="-translate-y-[0.4px] font-normal text-muted-foreground">
          {labels.send}
        </span>
      </Button>
      <Button
        size="icon-xs"
        variant="subtle"
        disabled={blocked}
        aria-label={labels.edit}
        onClick={onEdit}
      >
        <Pencil size={13} />
      </Button>
      <Button
        size="icon-xs"
        variant="subtle"
        disabled={blocked}
        aria-label={labels.remove}
        onClick={onRemove}
      >
        <X />
      </Button>
      <DropdownMenu
        align="end"
        width="compact"
        items={menu}
        trigger={
          <Button size="icon-xs" variant="subtle" disabled={blocked} aria-label={labels.more}>
            <Ellipsis />
          </Button>
        }
      />
    </div>
  );
});
