import { type FocusEvent, type MouseEvent, memo, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChatCenteredText } from '../../icons';
import { Button } from '../button/button';
import { ComposerQuoteList } from './composer-quote-list';
import type { ComposerQuote } from './conversation-composer-types';

export interface ComposerQuotePreviewProps {
  readonly items: readonly ComposerQuote[];
  readonly onRemoveItem?: (id: string) => void;
  readonly onClearAll?: () => void;
  readonly onJumpToQuote?: (id: string) => void;
}

/** Spec v6 quote capsule pill with a floating preview panel on hover or toggle. */
export const ComposerQuotePreview = memo(function ComposerQuotePreview({
  items,
  onRemoveItem,
  onClearAll,
  onJumpToQuote,
}: ComposerQuotePreviewProps) {
  const t = useTranslator(uiMessages);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = hovered || pinned;

  const cancelClose = usePersistCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  });

  const handleClose = usePersistCallback(() => {
    cancelClose();
    setHovered(false);
    setPinned(false);
  });
  const handleOpenHover = usePersistCallback(() => {
    cancelClose();
    setHovered(true);
  });
  const handleFocusTrigger = usePersistCallback((event: FocusEvent<HTMLButtonElement>) => {
    if (event.currentTarget.matches(':focus-visible')) {
      handleOpenHover();
    }
  });
  const handleScheduleClose = usePersistCallback(() => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setHovered(false);
      closeTimerRef.current = null;
    }, 120);
  });
  const handleToggle = usePersistCallback(() => {
    cancelClose();
    setHovered(false);
    setPinned((current) => !current);
  });
  const handleRemoveItem = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onRemoveItem?.(event.currentTarget.value);
  });
  const handleJumpItem = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onJumpToQuote?.(event.currentTarget.value);
    handleClose();
  });
  const handleClear = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onClearAll?.();
    handleClose();
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    const root = rootRef.current;
    const handleFocusOut = (event: globalThis.FocusEvent) => {
      if (!(event.relatedTarget instanceof Node) || !root?.contains(event.relatedTarget)) {
        handleClose();
      }
    };
    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
        triggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (pinned && event.target instanceof Node && !root?.contains(event.target)) {
        handleClose();
      }
    };
    root?.addEventListener('focusout', handleFocusOut);
    document.addEventListener('keydown', handleDocumentKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      root?.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('keydown', handleDocumentKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, pinned]);

  useEffect(() => cancelClose, []);

  if (items.length === 0) {
    return null;
  }

  const count = items.length;
  const viewLabel = count === 1 ? t('composerViewQuoteOne') : t('composerViewQuotes', { count });
  const countLabel = count === 1 ? t('composerQuoteCountOne') : t('composerQuoteCount', { count });
  const snippetLabel =
    count === 1 ? t('composerQuoteSnippetCountOne') : t('composerQuoteSnippetCount', { count });

  return (
    <div
      ref={rootRef}
      data-slot="composer-quote-capsule"
      className="relative inline-flex max-w-full items-center"
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-label={viewLabel}
        className="inline-flex h-8 w-[calc-size(max-content,round(up,size,1px))] min-w-24.5 max-w-full items-center gap-1.5 rounded-full bg-(--baton-composer-quote-fill) pl-3 pr-2 text-label font-medium text-foreground ring-shadow-control motion-safe:transition-colors hover:bg-(--baton-composer-quote-hover-fill) aria-expanded:bg-(--baton-composer-quote-hover-fill) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring forced-colors:border forced-colors:border-control"
        onClick={handleToggle}
        onFocus={handleFocusTrigger}
        onMouseEnter={handleOpenHover}
        onMouseLeave={handleScheduleClose}
      >
        <ChatCenteredText
          size={15}
          aria-hidden="true"
          className={open ? 'shrink-0 text-foreground' : 'shrink-0 text-muted-foreground'}
        />
        <span className="truncate tabular-nums">{countLabel}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('composerQuotePreviewLabel')}
          data-slot="composer-quote-panel"
          className="absolute bottom-full left-0 z-30 w-(--baton-width-quote-panel) max-w-[calc(100vw-2rem)] pb-5.5"
          onMouseEnter={handleOpenHover}
          onMouseLeave={handleScheduleClose}
        >
          <div className="baton-conversation-chrome w-(--baton-width-quote-panel) max-w-full overflow-hidden rounded-xl bg-popover font-composer text-popover-foreground shadow-menu forced-colors:border forced-colors:border-border">
            <div className="flex h-9 items-center justify-between gap-2 ring-shadow-divider px-3.5">
              <span className="inline-flex translate-y-[0.5px] items-center gap-1.25 text-stream-action/4 font-medium text-muted-foreground tabular-nums">
                <ChatCenteredText size={14} aria-hidden="true" className="shrink-0" />
                <span>{snippetLabel}</span>
              </span>
              {onClearAll && (
                <Button variant="ghost" size="inline" onClick={handleClear}>
                  <span className="translate-x-0.5 text-caption font-normal text-muted-foreground">
                    {t('composerClearAllQuotes')}
                  </span>
                </Button>
              )}
            </div>
            <ComposerQuoteList
              items={items}
              onRemoveItem={onRemoveItem ? handleRemoveItem : undefined}
              onJumpItem={onJumpToQuote ? handleJumpItem : undefined}
            />
          </div>
        </div>
      )}
    </div>
  );
});
