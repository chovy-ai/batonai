import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronRight, ChevronUp } from '../../icons';
import { cn } from '../../lib/cn';

export interface ConversationArchivedSectionProps {
  readonly label?: string;
  readonly count?: number;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** Optional subtle highlight for active sections such as Working. */
  readonly emphasized?: boolean;
  /** Pin this section to the bottom of the sidebar and animate its drawer upward. */
  readonly docked?: boolean;
  /** Optional progressive pagination button rendered below the visible items (e.g. "Show 25 more"). */
  readonly loadMoreLabel?: string;
  readonly onLoadMore?: () => void;
  readonly children: ReactNode;
}

/**
 * Collapsible disclosure section for conversation buckets (Working / Archived).
 * Supports inline expansion or bottom-docked upward drawer animation.
 */
export const ConversationArchivedSection = memo(function ConversationArchivedSection({
  label,
  count,
  open,
  onOpenChange,
  emphasized = false,
  docked = false,
  loadMoreLabel,
  onLoadMore,
  children,
}: ConversationArchivedSectionProps) {
  const t = useTranslator(uiMessages);
  const resolvedLabel = label ?? t('conversationArchived');
  const toggle = usePersistCallback(() => onOpenChange(!open));

  if (docked) {
    return (
      <div
        data-slot="conversation-archived-section"
        data-docked="true"
        data-open={open || undefined}
        className="flex shrink-0 flex-col border-t border-divider bg-background"
      >
        <div
          className={cn(
            'grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            {open && (
              <div className="baton-scrollbar flex max-h-72 flex-col gap-0.5 overflow-auto px-2 pt-2 pb-1">
                {children}
                {loadMoreLabel && onLoadMore && (
                  <button
                    type="button"
                    onClick={onLoadMore}
                    className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-caption text-muted-foreground motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <ChevronDown size={14} aria-hidden="true" className="size-3.5 opacity-75" />
                    <span>{loadMoreLabel}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className="flex h-10 w-full items-center justify-between px-3.5 text-label font-medium text-muted-foreground motion-safe:transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate">{resolvedLabel}</span>
            {count !== undefined && (
              <span className="font-mono text-caption text-muted-foreground/80 tabular-nums">
                · {count}
              </span>
            )}
          </span>
          <ChevronUp
            size={14}
            aria-hidden="true"
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>
    );
  }

  return (
    <div
      data-slot="conversation-archived-section"
      data-open={open || undefined}
      className="flex shrink-0 flex-col bg-background"
    >
      <div className="px-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className={
            emphasized
              ? 'flex h-7 w-full items-center justify-between rounded-md px-2.5 text-caption font-medium text-muted-foreground motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
              : 'flex h-7 w-full items-center justify-between rounded-md px-2.5 text-caption font-normal text-muted-foreground motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
          }
        >
          <span>{resolvedLabel}</span>
          <span className="flex items-center gap-1.5 font-mono text-caption text-muted-foreground/80 tabular-nums">
            {count !== undefined && <span>{count}</span>}
            <ChevronRight
              size={12}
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
        <div className="baton-scrollbar flex max-h-96 flex-col gap-0.5 overflow-auto px-1.5 pb-0.5">
          {children}
          {loadMoreLabel && onLoadMore && (
            <button
              type="button"
              onClick={onLoadMore}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-caption text-muted-foreground/85 motion-safe:transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <ChevronDown size={14} aria-hidden="true" className="size-3.5 opacity-75" />
              <span>{loadMoreLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});
