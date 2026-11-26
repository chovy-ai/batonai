import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';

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
    return 'grid min-w-0 gap-2 rounded-md border border-control bg-input p-2 text-foreground motion-safe:transition-shadow';
  }
  const shadow = active
    ? 'shadow-composer-active'
    : 'shadow-composer focus-within:shadow-composer-active';
  return cn(
    'grid min-w-0 gap-0.5 rounded-(--baton-radius-composer) bg-composer px-3.5 pt-2.5 pb-1.5 text-foreground motion-safe:transition-shadow forced-colors:border forced-colors:border-border',
    shadow,
  );
}
