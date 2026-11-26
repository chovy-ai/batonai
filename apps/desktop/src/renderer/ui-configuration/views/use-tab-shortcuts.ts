import { detectShortcutPlatform, usePersistCallback } from '@batonai/ui';
import { useEffect } from 'react';
import type { IUiConfigurationService, UITab } from '../ui-configuration.interface';

export interface NavigationShortcutOptions {
  readonly dialogOpen: boolean;
  readonly onToggleSidebar?: () => void;
  readonly onNewConversation?: () => void;
}

export interface ShortcutKeyEventLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly defaultPrevented: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
  preventDefault(): void;
}

function targetForShortcut(
  event: ShortcutKeyEventLike,
  tabs: readonly UITab[],
  activeId: string | undefined,
) {
  const { key, ctrlKey, metaKey, shiftKey } = event;
  if (ctrlKey && !metaKey && key === 'Tab' && tabs.length > 1) {
    const step = shiftKey ? -1 : 1;
    const index = tabs.findIndex((tab) => tab.id === activeId);
    return tabs[(index + step + tabs.length) % tabs.length];
  }
  if (!shiftKey && /^[1-9]$/.test(key)) {
    return key === '9' ? tabs.at(-1) : tabs[Number(key) - 1];
  }
  return undefined;
}

function handleTabCommand(
  event: ShortcutKeyEventLike,
  configuration: IUiConfigurationService,
  {
    onToggleSidebar,
    onNewConversation,
  }: Pick<NavigationShortcutOptions, 'onToggleSidebar' | 'onNewConversation'>,
): void {
  const { activeTabId, tabs } = configuration.model;
  switch (event.key.toLowerCase()) {
    case 't':
      if (configuration.openNewTab()) {
        event.preventDefault();
      }
      break;
    case 'n':
      if (onNewConversation) {
        event.preventDefault();
        onNewConversation();
      } else if (configuration.openNewTab()) {
        event.preventDefault();
      }
      break;
    case 'w':
      if (activeTabId && tabs.length > 1) {
        event.preventDefault();
        configuration.closeTab(activeTabId);
      }
      break;
    case '[':
      event.preventDefault();
      configuration.goBack();
      break;
    case ']':
      event.preventDefault();
      configuration.goForward();
      break;
    case 'b':
      if (onToggleSidebar) {
        event.preventDefault();
        onToggleSidebar();
      }
      break;
  }
}

export function dispatchTabShortcut(
  event: ShortcutKeyEventLike,
  configuration: IUiConfigurationService,
  { dialogOpen, onToggleSidebar, onNewConversation }: NavigationShortcutOptions,
  platform: 'mac' | 'windows' | 'other' = detectShortcutPlatform(),
): void {
  if (dialogOpen || event.defaultPrevented || event.repeat || event.isComposing || event.altKey) {
    return;
  }
  const { activeTabId, tabs } = configuration.model;
  const onMac = platform === 'mac';
  const mod = onMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!mod && !(event.ctrlKey && !event.metaKey && event.key === 'Tab')) {
    return;
  }
  const target = targetForShortcut(event, tabs, activeTabId);
  if (target) {
    event.preventDefault();
    configuration.selectTab(target.id);
    return;
  }
  if (mod && !event.shiftKey) {
    handleTabCommand(event, configuration, { onToggleSidebar, onNewConversation });
  }
}

export function useTabShortcuts(
  configuration: IUiConfigurationService,
  { dialogOpen, onToggleSidebar, onNewConversation }: NavigationShortcutOptions,
) {
  const handleShortcut = usePersistCallback((event: KeyboardEvent) => {
    dispatchTabShortcut(event, configuration, {
      dialogOpen,
      onToggleSidebar,
      onNewConversation,
    });
  });

  useEffect(() => {
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);
}
