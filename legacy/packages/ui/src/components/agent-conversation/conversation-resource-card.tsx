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
  'group flex h-12 w-full min-w-0 items-center gap-1.5 rounded-none px-1.5 text-start text-stream-title leading-tight text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45';

const rowClassName =
  'group flex h-8.5 w-full min-w-0 items-center gap-1.5 rounded-(--baton-radius-stream-control) ps-2 pe-1.5 text-start text-stream-title leading-tight text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45';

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
      className="w-full @container rounded-xl bg-popover px-1.5 pb-2.5 text-foreground shadow-panel-sm forced-colors:border forced-colors:border-border"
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
            <div className="flex h-12 min-w-0 items-center gap-1.5 px-1.5 text-stream-title leading-tight">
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
          <hr className="mx-1 mt-0 mb-2.25 h-px border-0 ring-shadow-divider-top" />
        </>
      )}
      <div className="grid min-w-0 gap-1">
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
              className="flex size-4 shrink-0 items-center justify-center text-muted-foreground group-hover:text-foreground [&_svg]:size-4"
            >
              {item.icon}
            </span>
            <span className="shrink-0 font-medium text-foreground">{item.label}</span>
            <span className="ms-auto min-w-0 translate-y-px [&_.font-mono]:translate-y-px truncate text-caption text-muted-foreground tabular-nums">
              {item.meta}
            </span>
            <ChevronRight
              size={12}
              aria-hidden="true"
              className="-ms-0.5 shrink-0 text-muted-foreground opacity-58 motion-safe:transition-[transform,opacity] group-hover:translate-x-0.5 group-hover:opacity-90"
            />
          </button>
        ))}
      </div>
    </aside>
  );
});
