import { memo, type ReactNode, useEffect } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { MotionPresence } from '../motion-presence/motion-presence';

const higherOverlaySelector =
  '[data-slot="dialog"], [data-slot="sheet"], [data-slot="popover"], [data-slot="command-dialog"], [data-slot="kanban-preview-panel"], [role="alertdialog"], [role="menu"], [role="listbox"]';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export interface SelectionBarProps {
  /** Number of selected items; the bar hides when count <= 0. */
  count: number;
  /** Optional formatted selection summary (e.g. "已选 3 个任务"). Defaults to `已选 ${count} 项`. */
  summary?: string;
  onClear: () => void;
  clearLabel?: string;
  actions?: ReactNode;
  /** Accessible name for the batch action region. Default '批量操作'. */
  label?: string;
  /**
   * 'sticky' floats at the bottom of a scrolling container;
   * 'overlay' anchors absolutely at the bottom of a relative non-scrolling container (e.g. VirtualList).
   */
  position?: 'sticky' | 'overlay';
  /** Fits bar width to content with subtle border and compact controls. */
  compact?: boolean;
}

export const SelectionBar = memo(function SelectionBar({
  count,
  summary,
  onClear,
  clearLabel,
  actions,
  label,
  position = 'sticky',
  compact = false,
}: SelectionBarProps) {
  const t = useTranslator(uiMessages);
  const clear = usePersistCallback(() => {
    onClear();
  });

  useEffect(() => {
    if (count <= 0) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
        return;
      }
      if (isEditableElement(event.target) || document.querySelector(higherOverlaySelector)) {
        return;
      }
      event.preventDefault();
      clear();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [count]);

  return (
    <MotionPresence open={count > 0} kind="selection">
      <div
        data-slot="selection-bar"
        data-position={position}
        className={cn(
          'pointer-events-none z-20 px-3',
          position === 'overlay'
            ? compact
              ? 'absolute inset-x-0 bottom-4'
              : 'absolute inset-x-0 bottom-3'
            : 'sticky bottom-3 pb-3',
        )}
      >
        <section
          aria-label={label ?? t('selectionBarLabel')}
          className={cn(
            'pointer-events-auto mx-auto flex flex-wrap items-center rounded-xl bg-popover text-popover-foreground shadow-floating forced-colors:border forced-colors:border-border motion-safe:animate-[baton-selection-in_var(--baton-duration-selection)_var(--baton-ease-panel)]',
            compact
              ? 'h-12 w-fit max-w-full gap-4 rounded-xl px-4 py-2'
              : 'max-w-xl justify-between gap-2 px-3 py-2',
          )}
        >
          <p
            role="status"
            aria-live="polite"
            className={cn(
              'font-medium text-muted-foreground',
              compact ? 'min-w-16.5 text-label task-heading-baseline' : 'text-caption tabular-nums',
            )}
          >
            {summary ?? t('multiSelectCount', { count })}
          </p>
          <div className={cn('flex flex-wrap items-center', compact ? 'gap-1.75' : 'gap-2')}>
            <div className={compact ? 'grid min-w-13.5' : 'contents'}>
              <Button size={compact ? 'task-batch' : 'sm'} variant="outline" onClick={clear}>
                <span className={compact ? 'text-task-property' : undefined}>
                  {clearLabel ?? t('selectionBarClear')}
                </span>
              </Button>
            </div>
            {actions}
          </div>
        </section>
      </div>
    </MotionPresence>
  );
});
