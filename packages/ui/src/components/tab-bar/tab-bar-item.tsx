import { type KeyboardEvent, type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { BatonIconContext } from '../../icons/baton-icon';
import { cn } from '../../lib/cn';
import { ContextMenu } from '../context-menu/context-menu';
import type { MenuEntry } from '../menu-items/menu-items';
import { RunStatusIcon } from '../run-status/run-status-icon';
import { TabBarActiveFlares } from './tab-bar-active-flares';
import type { TabBarTab } from './tab-bar-types';

const activeIconContext = { size: 24, weight: 'duotone' } as const;
const inactiveIconContext = { size: 24, weight: 'regular' } as const;

interface TabBarItemProps {
  tab: TabBarTab;
  active: boolean;
  compact?: boolean;
  panelId?: string;
  /** False for the last remaining tab, which cannot be closed. */
  closable: boolean;
  /** Draw the hairline separator on the left edge. */
  separator: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onCloseOthers: (id: string) => void;
}

function tabLabelOffset(compact: boolean, active: boolean) {
  if (compact) {
    return undefined;
  }
  return active ? '-top-px' : '-top-[0.5px]';
}

export const TabBarItem = memo(function TabBarItem({
  tab,
  active,
  compact = false,
  panelId,
  closable,
  separator,
  onSelect,
  onClose,
  onCloseOthers,
}: TabBarItemProps) {
  const t = useTranslator(uiMessages);
  const { id, title, icon, status } = tab;

  const select = usePersistCallback(() => onSelect(id));
  const close = usePersistCallback(() => {
    if (closable) {
      onClose(id);
    }
  });
  const closeOthers = usePersistCallback(() => onCloseOthers(id));

  // Stop the middle button from starting autoscroll; close on its click like a browser.
  const handleMouseDown = usePersistCallback((event: MouseEvent) => {
    if (event.button === 1) {
      event.preventDefault();
    }
  });
  const handleAuxClick = usePersistCallback((event: MouseEvent) => {
    if (event.button === 1) {
      event.preventDefault();
      close();
    }
  });
  const handleKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      close();
    }
  });

  const menuItems = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'close',
        label: t('close'),
        shortcut: ['Mod', 'W'],
        disabled: !closable,
        onSelect: close,
      },
      {
        id: 'close-others',
        label: t('tabBarCloseOtherTabs'),
        disabled: !closable,
        onSelect: closeOthers,
      },
    ],
    [closable, t],
  );

  return (
    <div
      data-slot="tab-bar-item"
      data-tab-id={id}
      data-active={active || undefined}
      className={cn(
        'group/tab relative flex shrink-0 items-end',
        active
          ? 'z-10 h-9 w-auto max-w-55 min-w-37 pt-0'
          : 'h-full min-w-[174px] max-w-55 items-center px-0 py-1.5',
        compact && 'w-42 min-w-32 max-w-42',
        compact && 'h-8.5 items-end px-0 py-0',
      )}
    >
      {separator && (
        <span
          aria-hidden="true"
          data-slot="tab-bar-separator"
          className="pointer-events-none absolute top-1/2 left-0 z-10 h-3.5 w-px -translate-y-1/2 bg-divider motion-safe:transition-opacity group-hover/tab:opacity-0 [[data-slot=tab-bar-item]:hover+*>&]:opacity-0"
        />
      )}
      {active && !compact && <TabBarActiveFlares />}
      <ContextMenu items={menuItems}>
        <button
          type="button"
          role="tab"
          aria-selected={active}
          aria-controls={panelId}
          tabIndex={active ? 0 : -1}
          onClick={select}
          onMouseDown={handleMouseDown}
          onAuxClick={handleAuxClick}
          onKeyDown={handleKeyDown}
          className={cn(
            'relative flex min-w-0 items-center gap-1.5 px-2.75 text-label select-none motion-safe:transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
            closable && active && 'pr-7',
            closable && !active && 'group-hover/tab:pr-6',
            active
              ? 'h-full w-full rounded-t-lg bg-background font-medium text-foreground ring-shadow-tab-active forced-colors:border forced-colors:border-b-0 forced-colors:border-shell'
              : 'h-7 w-full translate-y-0.5 rounded-md text-muted-foreground hover:bg-selection hover:text-foreground',
            compact && 'h-full gap-1.5 border-0 pb-px text-label',
          )}
        >
          {status ? (
            <RunStatusIcon status={status} />
          ) : (
            icon && (
              <BatonIconContext.Provider value={active ? activeIconContext : inactiveIconContext}>
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative flex shrink-0 opacity-85 [&>svg]:size-[15px]',
                    active && '-top-[0.5px]',
                    compact && 'opacity-100 [&>svg]:size-[15px]',
                  )}
                >
                  {icon}
                </span>
              </BatonIconContext.Provider>
            )
          )}
          <span
            className={cn(
              'relative min-w-0 flex-1 truncate text-left',
              tabLabelOffset(compact, active),
            )}
          >
            {title}
          </span>
        </button>
      </ContextMenu>
      {closable && (
        // Pointer shortcut. The tab exposes the same action via Delete and its context menu.
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onMouseDown={(event) => event.preventDefault()}
          aria-label={t('tabBarCloseNamed', { title })}
          onClick={close}
          className={cn(
            'absolute right-1.5 z-10 flex size-5 items-center justify-center rounded-xs text-muted-foreground hover:bg-secondary-hover hover:text-foreground focus-visible:opacity-100 [&_svg]:size-3',
            active
              ? 'top-[calc(50%-0.5px)] -translate-y-1/2 opacity-80 hover:opacity-100'
              : 'top-1/2 -translate-y-1/2 opacity-0 group-hover/tab:opacity-100',
            compact && 'right-[4.5px] top-[16.5px] -translate-y-1/2 [&_svg]:size-3',
          )}
        >
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
