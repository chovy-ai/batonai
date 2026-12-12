import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';
import type { ComposerAction } from './composer-action-button';

export type ComposerSendShortcut = 'modifier_enter' | 'enter' | 'single_line_enter';

export function composerShortcutKeys(
  mode: ComposerSendShortcut = 'modifier_enter',
  multiline = false,
  alternate = false,
): readonly string[] {
  if (mode === 'modifier_enter' || (mode === 'single_line_enter' && multiline)) {
    return alternate ? ['Mod', 'Shift', 'Enter'] : ['Mod', 'Enter'];
  }
  return alternate ? ['Mod', 'Enter'] : ['Enter'];
}

export function composerKeyIntent(
  event: KeyboardEvent['nativeEvent'],
  mode: ComposerSendShortcut,
  multiline: boolean,
): 'submit' | 'alternate' | undefined {
  if (
    event.defaultPrevented ||
    event.key !== 'Enter' ||
    event.altKey ||
    event.isComposing ||
    event.keyCode === 229
  ) {
    return undefined;
  }
  const modifier = event.metaKey || event.ctrlKey;
  const keys = composerShortcutKeys(mode, multiline);
  if (keys.includes('Mod')) {
    return modifier ? (event.shiftKey ? 'alternate' : 'submit') : undefined;
  }
  return event.shiftKey ? undefined : modifier ? 'alternate' : 'submit';
}

function isEditableField(element: Element): boolean {
  return element instanceof HTMLTextAreaElement
    ? !element.disabled && !element.readOnly
    : element instanceof HTMLElement && element.isContentEditable;
}

function isComposerSubmitEvent(event: KeyboardEvent<HTMLFieldSetElement>): boolean {
  return (
    !event.defaultPrevented &&
    event.key === 'Enter' &&
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.nativeEvent.isComposing &&
    event.nativeEvent.keyCode !== 229
  );
}

export function submitFromEditor(
  event: KeyboardEvent<HTMLFieldSetElement>,
  action: ComposerAction | undefined,
  editor: HTMLElement | null,
): void {
  if (!action || !isComposerSubmitEvent(event)) {
    return;
  }
  const field =
    event.target instanceof Element && event.target.closest('textarea, [contenteditable]');
  if (!field || !editor?.contains(field) || !isEditableField(field)) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat && action.status === 'ready') {
    action.onActivate();
  }
}

export function composerSurfaceClassName(dock: boolean, active: boolean): string {
  if (!dock) {
    return 'grid min-w-0 gap-2 rounded-md bg-input p-2 text-foreground ring-shadow-control motion-safe:transition-shadow forced-colors:border forced-colors:border-border';
  }
  const shadow = active
    ? 'ring-shadow-composer-active'
    : 'ring-shadow-composer focus-within:ring-shadow-composer-active';
  return cn(
    'grid min-w-0 gap-0 rounded-(--baton-radius-composer) bg-composer px-2 pt-3.5 pb-0 text-foreground motion-safe:transition-shadow forced-colors:border forced-colors:border-border',
    shadow,
  );
}

export function getDisabledReason(action?: ComposerAction): string | false | undefined {
  return action?.status !== 'ready' && action?.disabledReason;
}

export function getComposerShortcutAction(
  action: ComposerAction,
  secondary?: ComposerAction,
  override?: ComposerAction,
): ComposerAction | undefined {
  if (override) {
    return override;
  }
  return action.intent === 'stop'
    ? secondary?.intent === 'send' || secondary?.intent === 'save'
      ? secondary
      : undefined
    : action;
}

export function composerTrayClassName(
  appearance: 'default' | 'dock' | 'comment',
  hasHeader = false,
): string {
  return cn(
    'min-w-0',
    appearance === 'dock' &&
      hasHeader &&
      'grid gap-0 rounded-(--baton-radius-conversation-tray) bg-composer-tray px-1 pb-1.5 shadow-composer-tray forced-colors:border forced-colors:border-border',
  );
}

export function composerCardClassName({
  compact,
  dock,
  active,
  insetEditor,
  hasTray,
  comment,
  commentSize,
}: {
  compact: boolean;
  dock: boolean;
  active: boolean;
  insetEditor: boolean;
  hasTray: boolean;
  comment: boolean;
  commentSize: 'sm' | 'md';
}): string {
  if (compact) {
    return 'baton-conversation grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-(--baton-radius-2xl) bg-composer px-3 py-2 shadow-composer-tray';
  }
  return cn(
    composerSurfaceClassName(dock, active),
    insetEditor && 'rounded-(--baton-radius-conversation-input)',
    insetEditor && !hasTray && 'composer-elevated',
    comment && 'min-h-20.5 rounded-(--baton-radius-task-composer) px-3 pt-3 pb-2',
    comment && commentSize === 'md' && 'min-h-21',
  );
}
