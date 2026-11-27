import { memo, type ReactNode, useId } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronRight, ChevronUp, Maximize2, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface KanbanPreviewPanelProps {
  title: string;
  identifier: string;
  projectLabel?: string;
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
  projectLabel,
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
        'absolute inset-y-2.5 right-2.5 z-30 flex w-[min(520px,calc(100%_-_1.25rem))] flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-floating motion-safe:animate-[baton-peek-in_var(--baton-duration-peek)_var(--baton-ease-panel)]',
      )}
    >
      <header
        className={cn(
          'flex h-11 shrink-0 items-center justify-between gap-2 ring-shadow-divider',
          isCompact ? 'pl-2.5 pr-1.75' : 'px-3',
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
          <div className="flex shrink-0 items-center [&_button]:size-5">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanPreviousCard')}
              disabled={position <= 1}
              onClick={previous}
            >
              <ChevronUp
                strokeWidth={1.85}
                aria-hidden="true"
                className="size-3.5 translate-x-px text-muted-foreground"
              />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanNextCard')}
              disabled={position >= total}
              onClick={next}
            >
              <ChevronDown
                strokeWidth={1.85}
                aria-hidden="true"
                className="size-3.5 translate-x-px text-muted-foreground"
              />
            </Button>
          </div>
          <span className={cn('shrink-0 whitespace-nowrap font-mono text-caption tabular-nums')}>
            {position} / {total}
          </span>
          {isCompact && (
            <span
              aria-hidden="true"
              className="ml-1 mr-0.75 h-3.5 w-px -translate-x-1/2 shrink-0 bg-control"
            />
          )}
          {projectLabel && (
            <>
              <span className="-translate-y-px truncate">{projectLabel}</span>
              <ChevronRight
                size={12}
                strokeWidth={1.85}
                aria-hidden="true"
                className={cn('shrink-0 text-faint-foreground', isCompact && '-ml-0.5')}
              />
            </>
          )}
          <span
            className={cn(
              'truncate font-mono',
              isCompact
                ? '-ml-0.75 text-task-property leading-4 font-semibold text-foreground'
                : 'text-caption font-medium text-popover-foreground',
            )}
          >
            {identifier}
          </span>
        </div>
        <div
          className={cn(
            'flex shrink-0 items-center',
            isCompact ? 'gap-0 [&>button]:size-6' : 'gap-1',
          )}
        >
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
                <Maximize2
                  strokeWidth={1.85}
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
              </Button>
            ))}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t('kanbanClosePreview')}
            onClick={onClose}
          >
            <X strokeWidth={1.85} aria-hidden="true" className="size-3.5 text-muted-foreground" />
          </Button>
        </div>
      </header>
      <section
        aria-labelledby={titleId}
        className={cn(
          'baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain',
          isCompact ? 'px-5.5 pt-2.5 pb-4' : 'px-5 py-4',
        )}
      >
        <h2
          id={titleId}
          className={cn(
            'font-semibold break-words',
            isCompact ? 'max-w-90 text-[18.5px] leading-[23px]' : 'text-heading',
          )}
        >
          {title}
        </h2>
        {properties && (
          <div
            className={cn('flex flex-wrap items-center gap-1.5', isCompact ? 'mt-2.25' : 'mt-3')}
          >
            {properties}
          </div>
        )}
        {children}
      </section>
      {footer && (
        <footer
          className={cn('shrink-0', isCompact ? 'px-5.5 pt-1.5 pb-4' : 'ring-shadow-divider p-3')}
        >
          {footer}
        </footer>
      )}
    </aside>
  );
});
