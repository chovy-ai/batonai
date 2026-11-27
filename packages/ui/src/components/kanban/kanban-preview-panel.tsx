import { memo, type ReactNode, useId } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronUp, ExternalLink, Maximize2, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface KanbanPreviewPanelProps {
  title: string;
  identifier: string;
  position: number;
  total: number;
  properties?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
  /** Optional labeled full-page button text (when omitted, renders compact icon button). */
  openLabel?: string;
  size?: 'default' | 'compact';
  onNavigate: (direction: 'previous' | 'next') => void;
  onOpen?: () => void;
  onClose: () => void;
}

/** Overlay for a positioned board surface. The caller owns navigation and the open task. */
export const KanbanPreviewPanel = memo(function KanbanPreviewPanel({
  title,
  identifier,
  position,
  total,
  properties,
  children,
  footer,
  actions,
  openLabel,
  size = 'default',
  onNavigate,
  onOpen,
  onClose,
}: KanbanPreviewPanelProps) {
  const t = useTranslator(uiMessages);
  const titleId = useId();
  const isCompact = size === 'compact';
  const previous = usePersistCallback(() => onNavigate('previous'));
  const next = usePersistCallback(() => onNavigate('next'));

  return (
    <aside
      aria-label={t('kanbanPreviewTask', { identifier })}
      data-slot="kanban-preview-panel"
      className={cn(
        'absolute inset-y-2 right-2 z-30 flex w-[min(520px,calc(100%_-_1rem))] flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-floating motion-safe:animate-[baton-peek-in_var(--baton-duration-peek)_var(--baton-ease-panel)]',
      )}
    >
      <header
        className={cn(
          'flex h-11 shrink-0 items-center justify-between gap-2 ring-shadow-divider',
          isCompact ? 'pl-2.5 pr-3' : 'px-3',
        )}
      >
        <div className="flex min-w-0 items-center gap-2 text-caption text-muted-foreground">
          <div className="flex shrink-0 items-center">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanPreviousCard')}
              disabled={position <= 1}
              onClick={previous}
            >
              <ChevronUp aria-hidden="true" className="size-3.5 text-muted-foreground" />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanNextCard')}
              disabled={position >= total}
              onClick={next}
            >
              <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground" />
            </Button>
          </div>
          <span
            className={cn(
              'shrink-0 whitespace-nowrap font-mono text-caption tabular-nums',
              isCompact && '-ml-0.5',
            )}
          >
            {position} / {total}
          </span>
          {isCompact && <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />}
          <span
            className={cn(
              'truncate font-mono',
              isCompact
                ? 'ml-0.5 text-label leading-4 font-semibold text-subtle-foreground'
                : 'text-caption font-medium text-popover-foreground',
            )}
          >
            {identifier}
          </span>
        </div>
        <div className={cn('flex shrink-0 items-center', isCompact ? 'gap-1' : 'gap-1')}>
          {actions}
          {onOpen &&
            (openLabel ? (
              <span className={cn('grid', isCompact && 'min-w-20.75')}>
                <Button size={isCompact ? 'compact' : 'xs'} variant="outline" onClick={onOpen}>
                  <Maximize2 aria-hidden="true" className="size-3.5" />
                  {openLabel}
                </Button>
              </span>
            ) : (
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('kanbanOpenTask')}
                onClick={onOpen}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
              </Button>
            ))}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t('kanbanClosePreview')}
            onClick={onClose}
          >
            <X aria-hidden="true" className="size-4 text-muted-foreground" />
          </Button>
        </div>
      </header>
      <section
        aria-labelledby={titleId}
        className={cn(
          'baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain',
          isCompact ? 'px-5 pt-3.5 pb-4' : 'px-5 py-4',
        )}
      >
        <h2
          id={titleId}
          className={cn(
            'font-semibold break-words',
            isCompact ? 'text-title leading-6' : 'text-heading',
          )}
        >
          {title}
        </h2>
        {properties && (
          <div className={cn('flex flex-wrap items-center gap-1.5', isCompact ? 'mt-2' : 'mt-3')}>
            {properties}
          </div>
        )}
        {children}
      </section>
      {footer && (
        <footer
          className={cn('shrink-0', isCompact ? 'px-5 pt-1.5 pb-4' : 'border-t border-border p-3')}
        >
          {footer}
        </footer>
      )}
    </aside>
  );
});
