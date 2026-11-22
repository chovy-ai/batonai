import { type KeyboardEvent, type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { ContextMenu } from '../context-menu/context-menu';
import type { MenuEntry } from '../menu-items/menu-items';
import { RunStatusIcon } from '../run-status/run-status-icon';
import { TabBarActiveChrome } from './tab-bar-active-chrome';
import type { TabBarTab } from './tab-bar-types';

const titleFade = 'linear-gradient(to right, black calc(100% - 12px), transparent)';
const titleStyle = { maskImage: titleFade, WebkitMaskImage: titleFade };

interface TabBarItemProps {
  tab: TabBarTab;
  active: boolean;
  panelId?: string;
  /** False for the last remaining tab, which cannot be closed. */
  closable: boolean;
  /** Draw the hairline separator on the left edge. */
  separator: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onCloseOthers: (id: string) => void;
}

export const TabBarItem = memo(function TabBarItem({
  tab,
  active,
  panelId,
  closable,
  separator,
  onSelect,
  onClose,
  onCloseOthers,
}: TabBarItemProps) {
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
      { id: 'close', label: '关闭', shortcut: ['Mod', 'W'], disabled: !closable, onSelect: close },
      { id: 'close-others', label: '关闭其他标签', disabled: !closable, onSelect: closeOthers },
    ],
    [closable],
  );

  return (
    <div
      data-slot="tab-bar-item"
      data-tab-id={id}
      data-active={active || undefined}
      className={cn('group/tab relative h-9 w-40 min-w-32 shrink', active && 'z-10')}
    >
      {active ? (
        <TabBarActiveChrome />
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0.5 top-0 bottom-1 rounded-lg bg-muted opacity-0 motion-safe:transition-opacity group-hover/tab:opacity-100"
        />
      )}
      {separator && (
        <span
          aria-hidden="true"
          data-slot="tab-bar-separator"
          className="pointer-events-none absolute top-2 left-0 h-4 w-px bg-border motion-safe:transition-opacity group-hover/tab:opacity-0 [[data-slot=tab-bar-item]:hover+*>&]:opacity-0"
        />
      )}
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
            'relative flex size-full min-w-0 items-center gap-1.5 rounded-t-lg pr-7 pb-1 pl-2.5 text-caption select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
            active ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {status ? (
            <RunStatusIcon status={status} />
          ) : (
            icon && (
              <span aria-hidden="true" className="flex shrink-0 [&>svg]:size-3.5">
                {icon}
              </span>
            )
          )}
          <span
            className="min-w-0 flex-1 overflow-hidden text-left whitespace-nowrap"
            style={titleStyle}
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
          aria-label={`关闭「${title}」`}
          onClick={close}
          className={cn(
            'absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary-hover hover:text-foreground focus-visible:opacity-100 [&_svg]:size-3',
            active ? 'opacity-100' : 'opacity-0 group-hover/tab:opacity-100',
          )}
        >
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
