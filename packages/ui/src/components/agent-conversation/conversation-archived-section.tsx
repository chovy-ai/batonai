import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronRight } from '../../icons';

export interface ConversationArchivedSectionProps {
  readonly label?: string;
  readonly count?: number;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** Optional subtle highlight for active sections such as Working. */
  readonly emphasized?: boolean;
  /** Optional progressive pagination button rendered below the visible items (e.g. "Show 25 more"). */
  readonly loadMoreLabel?: string;
  readonly onLoadMore?: () => void;
  readonly children: ReactNode;
}

/**
 * Inline bottom-docked disclosure section for conversation buckets (Working / Settled).
 * Expands in place at the bottom of the sidebar without replacing the primary active list.
 */
export const ConversationArchivedSection = memo(function ConversationArchivedSection({
  label,
  count,
  open,
  onOpenChange,
  emphasized = false,
  loadMoreLabel,
  onLoadMore,
  children,
}: ConversationArchivedSectionProps) {
  const t = useTranslator(uiMessages);
  const resolvedLabel = label ?? t('conversationArchived');
  const toggle = usePersistCallback(() => onOpenChange(!open));

  return (
    <div
      data-slot="conversation-archived-section"
      data-open={open || undefined}
      className="flex shrink-0 flex-col border-t border-divider bg-background"
    >
      <div className="px-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className={
            emphasized
              ? 'flex h-6.5 w-full items-center justify-between rounded-md px-2.5 text-micro font-medium text-muted-foreground motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
              : 'flex h-6.5 w-full items-center justify-between rounded-md px-2.5 text-micro font-medium text-muted-foreground motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
          }
        >
          <span>{resolvedLabel}</span>
          <span className="flex items-center gap-1.5 font-mono text-micro text-muted-foreground/80 tabular-nums">
            {count !== undefined && <span>{count}</span>}
            <ChevronRight
              aria-hidden="true"
              className={
                open
                  ? 'size-3 rotate-90 motion-safe:transition-transform'
                  : 'size-3 motion-safe:transition-transform'
              }
            />
          </span>
        </button>
      </div>
      {open && (
        <div className="baton-scrollbar flex max-h-96 flex-col gap-0.5 overflow-auto px-1.5 pb-1.5">
          {children}
          {loadMoreLabel && onLoadMore && (
            <button
              type="button"
              onClick={onLoadMore}
              className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-caption text-muted-foreground/85 motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <ChevronDown size={12} aria-hidden="true" className="opacity-75" />
              <span>{loadMoreLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});
