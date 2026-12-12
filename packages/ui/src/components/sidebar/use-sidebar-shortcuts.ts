import { useEffect } from 'react';

export interface SidebarKeyboardShortcuts {
  readonly isMac?: boolean;
  readonly onToggleCommandPalette?: () => void;
  readonly onToggleSidebar?: () => void;
  readonly onNewConversation?: () => void;
  readonly onNavigateBack?: () => void;
  readonly onNavigateForward?: () => void;
  readonly onJumpToIndex?: (index: number) => void;
  readonly onStepConversation?: (direction: 'up' | 'down') => void;
  readonly onRenameActive?: () => void;
  readonly onUndoArchive?: () => void;
  readonly onJumpHintsChange?: (visible: boolean) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

function isModifierHoldKey(event: KeyboardEvent, isMac: boolean): boolean {
  return (isMac && event.key === 'Meta') || (!isMac && event.key === 'Control');
}

function handleModKeyShortcut(
  event: KeyboardEvent,
  key: string,
  target: HTMLElement | null,
  shortcuts: SidebarKeyboardShortcuts,
  clearHold: () => void,
): boolean {
  if (key === 'k' && shortcuts.onToggleCommandPalette) {
    event.preventDefault();
    clearHold();
    shortcuts.onToggleCommandPalette();
    return true;
  }
  if (key === 'b' && shortcuts.onToggleSidebar) {
    if (!target?.closest('[contenteditable="true"]')) {
      event.preventDefault();
      shortcuts.onToggleSidebar();
    }
    return true;
  }
  if (key === 'n' && shortcuts.onNewConversation) {
    event.preventDefault();
    shortcuts.onNewConversation();
    return true;
  }
  if (/^[1-9]$/.test(event.key) && !event.shiftKey && !event.altKey && shortcuts.onJumpToIndex) {
    event.preventDefault();
    clearHold();
    shortcuts.onJumpToIndex(Number(event.key) - 1);
    return true;
  }
  return false;
}

function resolveHistoryDirection(
  event: KeyboardEvent,
  mod: boolean,
  isMac: boolean,
): 'back' | 'forward' | null {
  if (mod && event.key === '[') {
    return 'back';
  }
  if (mod && event.key === ']') {
    return 'forward';
  }
  if (isMac || !event.altKey || isEditableElement(event.target)) {
    return null;
  }
  if (event.key === 'ArrowLeft') {
    return 'back';
  }
  return event.key === 'ArrowRight' ? 'forward' : null;
}

function handleNavigationShortcut(
  event: KeyboardEvent,
  mod: boolean,
  isMac: boolean,
  shortcuts: SidebarKeyboardShortcuts,
): boolean {
  const historyDirection = resolveHistoryDirection(event, mod, isMac);
  if (historyDirection) {
    const action =
      historyDirection === 'back' ? shortcuts.onNavigateBack : shortcuts.onNavigateForward;
    if (action) {
      event.preventDefault();
      event.stopPropagation();
      action();
    }
    return true;
  }
  if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
    if (shortcuts.onStepConversation) {
      event.preventDefault();
      shortcuts.onStepConversation(event.key === 'ArrowDown' ? 'down' : 'up');
    }
    return true;
  }
  return false;
}

function handleEditingShortcut(
  event: KeyboardEvent,
  mod: boolean,
  key: string,
  shortcuts: SidebarKeyboardShortcuts,
): void {
  if (isEditableElement(event.target)) {
    return;
  }
  if (event.key === 'F2' && shortcuts.onRenameActive) {
    event.preventDefault();
    shortcuts.onRenameActive();
  } else if (mod && key === 'z' && !event.shiftKey && shortcuts.onUndoArchive) {
    event.preventDefault();
    shortcuts.onUndoArchive();
  }
}

export function useSidebarShortcuts(shortcuts: SidebarKeyboardShortcuts | undefined): void {
  useEffect(() => {
    if (!shortcuts || typeof window === 'undefined') {
      return;
    }
    const isMac = shortcuts.isMac ?? /mac/i.test(navigator.platform ?? '');
    let holdTimer: ReturnType<typeof setTimeout> | null = null;

    const clearHold = () => {
      if (holdTimer !== null) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      shortcuts.onJumpHintsChange?.(false);
    };

    const startHoldIfEligible = (event: KeyboardEvent) => {
      if (holdTimer === null && !event.repeat && !isEditableElement(event.target)) {
        holdTimer = setTimeout(() => {
          holdTimer = null;
          shortcuts.onJumpHintsChange?.(true);
        }, 220);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (event.isComposing || target?.closest('[data-keybinding-capture]')) {
        return;
      }
      if (isModifierHoldKey(event, isMac)) {
        startHoldIfEligible(event);
        return;
      }
      const mod = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && handleModKeyShortcut(event, key, target, shortcuts, clearHold)) {
        return;
      }
      if (handleNavigationShortcut(event, mod, isMac, shortcuts)) {
        return;
      }
      handleEditingShortcut(event, mod, key, shortcuts);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (isModifierHoldKey(event, isMac)) {
        clearHold();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHold);
    return () => {
      clearHold();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHold);
    };
  }, [shortcuts]);
}
