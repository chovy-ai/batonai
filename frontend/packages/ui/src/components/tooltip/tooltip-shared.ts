import type { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import type { RefObject } from 'react';

export type TooltipActionsRef = RefObject<TooltipPrimitive.Root.Actions | null>;

export function createTooltipHoverTracker() {
  let hovered: { trigger: HTMLElement; owner: object; close: () => void } | null = null;
  return {
    hover(trigger: HTMLElement, owner: object, close: () => void) {
      hovered = { trigger, owner, close };
    },
    release(owner: object) {
      if (hovered?.owner === owner) {
        hovered = null;
      }
    },
    dismissUnfocused() {
      const tooltip = hovered;
      if (!tooltip) {
        return;
      }
      const focused = tooltip.trigger.ownerDocument.activeElement;
      if (focused && tooltip.trigger.contains(focused) && focused.matches(':focus-visible')) {
        return;
      }
      hovered = null;
      tooltip.close();
    },
  };
}

export type TooltipHoverTracker = ReturnType<typeof createTooltipHoverTracker>;
