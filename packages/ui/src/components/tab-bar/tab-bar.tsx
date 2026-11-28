import { type KeyboardEvent, memo, type ReactNode, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Plus } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';
import { TabBarHistory } from './tab-bar-history';
import { TabBarItem } from './tab-bar-item';
import type { TabBarHistory as TabBarHistoryValue, TabBarTab } from './tab-bar-types';
import { useTabStripScroll } from './use-tab-strip-scroll';

export type { TabBarHistoryValue as TabBarHistory, TabBarTab };

export interface TabBarProps {
  /** Open tabs in display order. */
  tabs: readonly TabBarTab[];
  density?: 'default' | 'compact' | 'task';
  activeId: string;
  /** ID of the panel showing the current tab's content. */
  panelId?: string;
  onSelect: (id: string) => void;
  /** Never called for the last remaining tab. */
  onClose: (id: string) => void;
  onCloseOthers: (id: string) => void;
  /** Optional leading chrome controls (e.g. sidebar toggle) placed before history arrows. */
  leading?: ReactNode;
  /** Back and forward for the current tab; omitted hides the buttons. */
  history?: TabBarHistoryValue;
  /** Creates a new conversation tab; omitted hides the button. */
  onNewTab?: () => void;
  /** Optional trailing chrome controls placed on the far right (e.g. abnormal daemon status). */
  trailing?: ReactNode;
  /** Accessible name for the tab list. Default '标签页'. */
  label?: string;
}

const newTabShortcut = ['Mod', 'T'] as const;
const focusKeys = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

/**
 * The app's top tab strip. Place it in `AppShell`'s `topBar` or `tabBar` slot; the shell supplies the
 * window drag region and the macOS traffic-light inset. The app owns tab state.
 */
export const TabBar = memo(function TabBar({
  tabs,
  density = 'default',
  activeId,
  panelId,
  onSelect,
  onClose,
  onCloseOthers,
  leading,
  history,
  onNewTab,
  trailing,
  label,
}: TabBarProps) {
  const t = useTranslator(uiMessages);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fadeStyle = useTabStripScroll(scrollerRef, activeId);
  const select = usePersistCallback(onSelect);
  const close = usePersistCallback((id: string) => {
    const scroller = scrollerRef.current;
    const items = scroller?.querySelectorAll<HTMLElement>('[role="tab"]');
    const index = tabs.findIndex((tab) => tab.id === id);
    if (items && items[index] === scroller?.ownerDocument.activeElement) {
      (items[index - 1] ?? items[index + 1])?.focus();
    }
    onClose(id);
  });
  const closeOthers = usePersistCallback(onCloseOthers);
  const closable = tabs.length > 1;
  const activeIndex = tabs.findIndex((tab) => tab.id === activeId);

  // Arrow keys move focus between tabs; Enter or Space selects (roving tabindex).
  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (!focusKeys.has(event.key)) {
      return;
    }
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
    const focused = document.activeElement;
    const current = focused instanceof HTMLElement ? items.indexOf(focused) : -1;
    if (current === -1) {
      return;
    }
    event.preventDefault();
    const last = items.length - 1;
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : event.key === 'ArrowLeft'
            ? Math.max(0, current - 1)
            : Math.min(last, current + 1);
    items[next]?.focus();
  });

  return (
    <div
      data-slot="tab-bar"
      className={cn(
        'flex h-full min-w-0 flex-1 items-center gap-1.5',
        density !== 'default' && 'gap-1',
      )}
    >
      {leading && <div className="flex shrink-0 items-center gap-1">{leading}</div>}
      {history && (
        <TabBarHistory
          history={history}
          compact={density === 'compact'}
          task={density === 'task'}
        />
      )}
      <div
        ref={scrollerRef}
        role="tablist"
        aria-label={label ?? t('tabBarLabel')}
        aria-orientation="horizontal"
        onKeyDown={handleKeyDown}
        style={fadeStyle}
        className={cn(
          '-ms-1.5 -mb-px flex h-[calc(100%+1px)] min-w-0 shrink items-end gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain px-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          density === 'compact' && '-translate-x-px gap-2',
          density === 'task' && '-ms-0.5',
        )}
      >
        {tabs.map((tab, index) => (
          <TabBarItem
            key={tab.id}
            tab={tab}
            compact={density === 'compact'}
            task={density === 'task'}
            active={index === activeIndex}
            panelId={index === activeIndex ? panelId : undefined}
            closable={closable && tab.closable !== false}
            separator={index > 0 && index !== activeIndex && index - 1 !== activeIndex}
            onSelect={select}
            onClose={close}
            onCloseOthers={closeOthers}
          />
        ))}
      </div>
      {onNewTab && (
        <div className={cn('-ms-3.5 flex shrink-0 items-center', density === 'compact' && '-ms-1')}>
          <Tooltip
            side="bottom"
            content={
              <span className="flex items-center gap-2">
                {t('tabBarNewConversation')} <Kbd keys={newTabShortcut} />
              </span>
            }
          >
            <Button
              variant="subtle"
              size="icon-xs"
              aria-label={t('tabBarNewConversation')}
              onClick={onNewTab}
            >
              <Plus
                aria-hidden="true"
                className={density === 'compact' ? 'size-3.25' : 'size-4'}
                strokeWidth={density === 'compact' ? 1.85 : undefined}
              />
            </Button>
          </Tooltip>
        </div>
      )}
      {trailing && (
        <div data-slot="tab-bar-trailing" className="ms-auto flex shrink-0 items-center gap-1.5">
          {trailing}
        </div>
      )}
    </div>
  );
});
