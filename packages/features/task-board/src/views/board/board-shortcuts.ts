import { usePersistCallback } from '@batonai/ui';
import { useEffect } from 'react';
import type { BoardViewPreset } from '../../task-board/task-board.interface';

export function getPresetTitleKey(preset: BoardViewPreset) {
  switch (preset) {
    case 'my_issues':
      return 'presetMyIssues';
    case 'my_agents':
      return 'presetMyAgents';
    case 'unread':
      return 'presetUnread';
    case 'all':
      return 'presetAll';
  }
}

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest(EDITABLE_SELECTOR));
}

function isInsideModalOrMenu(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(target.closest('[role="dialog"], [role="menu"], [role="listbox"]'));
}

export interface UseBoardShortcutsOptions {
  readonly disabled: boolean;
  readonly hasPeek: boolean;
  readonly onCreateIssue: () => void;
  readonly onClosePeek: () => void;
  readonly onNavigatePeek: (direction: 'previous' | 'next') => void;
}

export function useBoardShortcuts({
  disabled,
  hasPeek,
  onCreateIssue,
  onClosePeek,
  onNavigatePeek,
}: UseBoardShortcutsOptions): void {
  const handleKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.isComposing
    ) {
      return;
    }
    if (disabled || isEditableKeyboardTarget(event.target)) {
      return;
    }
    if (event.key === 'Escape' && hasPeek) {
      event.preventDefault();
      onClosePeek();
      return;
    }
    if (isInsideModalOrMenu(event.target)) {
      return;
    }
    if (event.key === 'c' && !event.shiftKey) {
      event.preventDefault();
      onCreateIssue();
    } else if (event.key === 'j' && hasPeek) {
      event.preventDefault();
      onNavigatePeek('next');
    } else if (event.key === 'k' && hasPeek) {
      event.preventDefault();
      onNavigatePeek('previous');
    }
  });

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
