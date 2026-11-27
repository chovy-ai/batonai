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

const peekDirections: Readonly<Record<string, 'previous' | 'next' | 'left' | 'right' | undefined>> =
  {
    j: 'next',
    k: 'previous',
    h: 'left',
    l: 'right',
  };

function modifiedKey(event: KeyboardEvent): boolean {
  return (
    event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing
  );
}

function previewHoveredCard(event: KeyboardEvent, toggle: (id: string) => void): boolean {
  if (event.key !== ' ' || event.repeat) {
    return false;
  }
  const card = document.querySelector<HTMLElement>('[data-slot="kanban-card"]:hover');
  if (!card?.dataset.itemId) {
    return false;
  }
  if (event.target instanceof Element && event.target.closest('button, a, [role="checkbox"]')) {
    return false;
  }
  event.preventDefault();
  toggle(card.dataset.itemId);
  return true;
}

export interface UseBoardShortcutsOptions {
  readonly disabled: boolean;
  readonly hasPeek: boolean;
  readonly onCreateIssue: () => void;
  readonly onTogglePeek: (id: string) => void;
  readonly onClosePeek: () => void;
  readonly onNavigatePeek: (direction: 'previous' | 'next' | 'left' | 'right') => void;
}

export function useBoardShortcuts({
  disabled,
  hasPeek,
  onCreateIssue,
  onClosePeek,
  onNavigatePeek,
  onTogglePeek,
}: UseBoardShortcutsOptions): void {
  const handleKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (modifiedKey(event)) {
      return;
    }
    if (disabled || isEditableKeyboardTarget(event.target)) {
      return;
    }
    if (
      isInsideModalOrMenu(event.target) ||
      document.querySelector(
        '[data-slot=popover][data-state=open], [role=menu][data-state=open], [role=listbox][data-state=open]',
      )
    ) {
      return;
    }
    if (previewHoveredCard(event, onTogglePeek)) {
      return;
    }
    if (event.key === 'Escape' && hasPeek) {
      event.preventDefault();
      onClosePeek();
      return;
    }
    if (event.key === 'c' && !event.shiftKey) {
      event.preventDefault();
      onCreateIssue();
      return;
    }
    const direction = peekDirections[event.key];
    if (hasPeek && direction) {
      event.preventDefault();
      onNavigatePeek(direction);
    }
  });

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
