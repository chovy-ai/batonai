import { memo, type ReactNode, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';

const nestedOverlaySelector =
  '[data-slot="dialog"], [data-slot="sheet"], [data-slot="popover"], [data-slot="command-dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

interface DetailInspectorOverlayProps {
  title: string;
  width: number | '100%';
  onClose: () => void;
  children: ReactNode;
}

export const DetailInspectorOverlay = memo(function DetailInspectorOverlay({
  title,
  width,
  onClose,
  children,
}: DetailInspectorOverlayProps) {
  const t = useTranslator(uiMessages);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const onKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
      return;
    }
    if (document.querySelector(nestedOverlaySelector)) {
      return;
    }
    event.preventDefault();
    onClose();
  });

  useEffect(() => {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Keep the overlay's first Escape available instead of opening the close button tooltip on mount.
    headingRef.current?.focus();

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      restoreFocusRef.current?.focus();
    };
  }, []);

  const closeLabel = t('detailInspectorClose', { title });

  return (
    <aside
      data-slot="detail-inspector-overlay"
      aria-label={title}
      onKeyDown={(event) => onKeyDown(event.nativeEvent)}
      style={{ width }}
      className="absolute inset-y-0 right-0 z-30 flex max-w-full flex-col bg-popover text-popover-foreground shadow-floating forced-colors:border-l forced-colors:border-border motion-safe:animate-[baton-sheet-in-right_var(--baton-duration-panel)_var(--baton-ease-panel)]"
    >
      <header className="flex h-(--baton-page-header-height) shrink-0 items-center justify-between gap-2 ring-shadow-divider-bottom px-4">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="truncate text-section font-medium outline-none"
        >
          {title}
        </h2>
        <TooltipProvider>
          <Tooltip content={closeLabel}>
            <Button variant="ghost" size="icon-sm" aria-label={closeLabel} onClick={onClose}>
              <X aria-hidden="true" />
            </Button>
          </Tooltip>
        </TooltipProvider>
      </header>
      <div className="baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {children}
      </div>
    </aside>
  );
});
