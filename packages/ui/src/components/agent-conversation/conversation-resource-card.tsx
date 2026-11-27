import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';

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
  'group flex h-9.5 w-full min-w-0 items-center gap-1.5 rounded-none px-0 text-start text-[12px] leading-tight text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45';

const rowClassName =
  'group flex h-8.75 w-full min-w-0 items-center gap-1.5 rounded-none px-0 text-start text-[12px] leading-tight text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45';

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
      className="w-full baton-conversation rounded-(--baton-radius-sheet) bg-sidebar px-3 pb-0 text-foreground ring-shadow-divider forced-colors:border forced-colors:border-border"
    >
      {header && (
        <>
          {header.onSelect ? (
            <button type="button" className={headerRowClassName} onClick={header.onSelect}>
              {header.icon && <span className="flex shrink-0 items-center">{header.icon}</span>}
              <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                {header.title}
              </span>
              {header.trailing && (
                <span className="flex shrink-0 items-center text-muted-foreground">
                  {header.trailing}
                </span>
              )}
            </button>
          ) : (
            <div className="flex h-8.75 min-w-0 items-center gap-1.5 px-0 text-[12px] leading-tight">
              {header.icon && <span className="flex shrink-0 items-center">{header.icon}</span>}
              <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                {header.title}
              </span>
              {header.trailing && (
                <span className="flex shrink-0 items-center text-muted-foreground">
                  {header.trailing}
                </span>
              )}
            </div>
          )}
          <hr className="mx-0 my-0 h-0 border-0 ring-shadow-divider" />
        </>
      )}
      <div className="grid min-w-0 divide-y-0 [&>button+button]:ring-shadow-divider">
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
              <span className="ms-auto min-w-0 truncate font-mono text-micro text-muted-foreground tabular-nums">
                {item.meta}
              </span>
            )}
          </button>
        ))}
      </div>
    </aside>
  );
});
