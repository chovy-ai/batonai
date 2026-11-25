import { memo, type ReactNode, useId } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronUp, ExternalLink, X } from '../../icons';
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
  onNavigate,
  onOpen,
  onClose,
}: KanbanPreviewPanelProps) {
  const t = useTranslator(uiMessages);
  const titleId = useId();
  const previous = usePersistCallback(() => onNavigate('previous'));
  const next = usePersistCallback(() => onNavigate('next'));

  return (
    <aside
      aria-label={t('kanbanPreviewTask', { identifier })}
      data-slot="kanban-preview-panel"
      className="absolute inset-y-2 right-2 z-30 flex w-[min(520px,calc(100%_-_1rem))] flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-floating forced-colors:border forced-colors:border-border"
    >
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <div className="flex min-w-0 items-center gap-2.5 text-caption text-muted-foreground">
          <div className="flex shrink-0 items-center">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanPreviousCard')}
              disabled={position <= 1}
              onClick={previous}
            >
              <ChevronUp aria-hidden="true" />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanNextCard')}
              disabled={position >= total}
              onClick={next}
            >
              <ChevronDown aria-hidden="true" />
            </Button>
          </div>
          <span className="shrink-0 tabular-nums">
            {position} / {total}
          </span>
          <span className="truncate font-medium text-popover-foreground">{identifier}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {onOpen && (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('kanbanOpenTask')}
              onClick={onOpen}
            >
              <ExternalLink aria-hidden="true" />
            </Button>
          )}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t('kanbanClosePreview')}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </header>
      <section
        aria-labelledby={titleId}
        className="baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5"
      >
        <h2 id={titleId} className="text-heading font-semibold break-words">
          {title}
        </h2>
        {properties && <div className="mt-3 flex flex-wrap gap-1.5">{properties}</div>}
        {children}
      </section>
      {footer && <footer className="shrink-0 border-t border-border p-3">{footer}</footer>}
    </aside>
  );
});
