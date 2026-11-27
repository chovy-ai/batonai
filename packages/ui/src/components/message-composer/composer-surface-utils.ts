import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';
import type { ComposerAction } from './composer-action-button';

export function isEditableField(element: Element): boolean {
  return element instanceof HTMLTextAreaElement
    ? !element.disabled && !element.readOnly
    : element instanceof HTMLElement && element.isContentEditable;
}

export function isComposerSubmitEvent(event: KeyboardEvent<HTMLFieldSetElement>): boolean {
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

export function composerSurfaceClassName(dock: boolean, active: boolean): string {
  if (!dock) {
    return 'grid min-w-0 gap-2 rounded-md bg-input p-2 text-foreground ring-shadow-control motion-safe:transition-shadow forced-colors:border forced-colors:border-border';
  }
  const shadow = active
    ? 'ring-shadow-composer-active'
    : 'ring-shadow-composer focus-within:ring-shadow-composer-active';
  return cn(
    'grid min-w-0 gap-0 rounded-(--baton-radius-composer) bg-composer ps-2.5 pe-2 pt-3 pb-2 text-foreground motion-safe:transition-shadow forced-colors:border forced-colors:border-border',
    shadow,
  );
}

export function getDisabledReason(action?: ComposerAction): string | false | undefined {
  return action?.status !== 'ready' && action?.disabledReason;
}

export function getComposerShortcutAction(
  action: ComposerAction,
  secondary?: ComposerAction,
): ComposerAction | undefined {
  return action.intent === 'stop' ? (secondary?.intent === 'send' ? secondary : undefined) : action;
}

export function composerTrayClassName(appearance: 'default' | 'dock' | 'comment'): string {
  return cn(
    'min-w-0',
    appearance !== 'default' &&
      'grid gap-1 rounded-(--baton-radius-composer-tray) bg-composer-tray p-1 shadow-composer-tray forced-colors:border forced-colors:border-border',
    appearance === 'dock' && 'rounded-(--baton-radius-conversation-tray)',
    appearance === 'comment' &&
      'gap-0.5 rounded-(--baton-radius-task-composer-tray) pb-1.5 ring-shadow',
  );
}
