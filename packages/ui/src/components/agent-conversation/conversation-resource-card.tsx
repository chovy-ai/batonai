import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronRight } from '../../icons';

export interface ConversationResourceCardHeader {
  readonly icon?: ReactNode;
  readonly title: string;
  readonly trailing?: ReactNode;
  readonly onSelect?: () => void;
}

export interface ConversationResourceCardItem {
  readonly id: string;
  readonly icon: ReactNode;
  readonly label: string;
  readonly meta?: ReactNode;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}

export interface ConversationResourceCardProps {
  readonly label?: string;
  readonly header?: ConversationResourceCardHeader;
  readonly items: readonly ConversationResourceCardItem[];
}

const headerRowClassName =
  'group flex h-7.5 w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 text-start text-[12.5px] leading-tight text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45';

const rowClassName =
  'group flex h-7.5 w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-start text-[12.5px] leading-tight text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45';

/** Compact overview card for conversation resources (changes, pull requests, files, previews). */
export const ConversationResourceCard = memo(function ConversationResourceCard({
  label,
  header,
  items,
}: ConversationResourceCardProps) {
  const t = useTranslator(uiMessages);
  const resolvedLabel = label ?? t('conversationResourceOverview');
  return (
    <aside
      aria-label={resolvedLabel}
      data-slot="conversation-resource-card"
      className="w-full rounded-(--baton-radius-conversation) bg-popover p-1.5 pb-2.5 text-popover-foreground shadow-panel-sm forced-colors:border forced-colors:border-border"
    >
      {header && (
        <>
          {header.onSelect ? (
            <button type="button" className={headerRowClassName} onClick={header.onSelect}>
              {header.icon && <span className="flex shrink-0 items-center">{header.icon}</span>}
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {header.title}
              </span>
              {header.trailing && (
                <span className="flex shrink-0 items-center text-muted-foreground">
                  {header.trailing}
                </span>
              )}
            </button>
          ) : (
            <div className="flex h-7.5 min-w-0 items-center gap-1.5 px-1.5 text-[12.5px] leading-tight">
              {header.icon && <span className="flex shrink-0 items-center">{header.icon}</span>}
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {header.title}
              </span>
              {header.trailing && (
                <span className="flex shrink-0 items-center text-muted-foreground">
                  {header.trailing}
                </span>
              )}
            </div>
          )}
          <hr className="mx-1 mt-1.25 mb-1.5 h-px border-0 bg-divider" />
        </>
      )}
      <div className="grid min-w-0 gap-0.5">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            className={rowClassName}
            onClick={item.onSelect}
          >
            <span
              aria-hidden="true"
              className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-3.5"
            >
              {item.icon}
            </span>
            <span className="shrink-0 font-medium text-foreground">{item.label}</span>
            {item.meta != null && (
              <span className="ms-auto min-w-0 truncate text-micro text-muted-foreground tabular-nums">
                {item.meta}
              </span>
            )}
            <ChevronRight
              size={13}
              aria-hidden="true"
              className={
                item.meta != null
                  ? 'shrink-0 text-muted-foreground/70 group-hover:text-foreground'
                  : 'ms-auto shrink-0 text-muted-foreground/70 group-hover:text-foreground'
              }
            />
          </button>
        ))}
      </div>
    </aside>
  );
});
