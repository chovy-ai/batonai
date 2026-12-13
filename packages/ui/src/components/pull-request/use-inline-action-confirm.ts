import { type MouseEvent, useState } from 'react';

interface ArmedAction {
  readonly scopeKey: string;
  readonly action: string;
  readonly element: HTMLElement;
  readonly ref: (node: HTMLElement | null) => (() => void) | undefined;
}

export interface InlineConfirmHandlers {
  readonly ref: ((node: HTMLElement | null) => (() => void) | undefined) | undefined;
  readonly onClick: (event: MouseEvent<HTMLElement>) => void;
  readonly onBlur: () => void;
}

export interface InlineActionConfirmController {
  readonly isArmed: (action: string) => boolean;
  readonly disarm: () => void;
  readonly getRef: (
    action: string,
  ) => ((node: HTMLElement | null) => (() => void) | undefined) | undefined;
  readonly trigger: (action: string, element: HTMLElement, onConfirm: () => void) => void;
  readonly props: (action: string, onConfirm: () => void) => InlineConfirmHandlers;
}

const CONFIRM_TIMEOUT_MS = 3000;

export function useInlineActionConfirm(scopeKey: string): InlineActionConfirmController {
  const [armed, setArmed] = useState<ArmedAction | null>(null);
  if (armed !== null && armed.scopeKey !== scopeKey) {
    setArmed(null);
  }
  const active = armed?.scopeKey === scopeKey ? armed : null;

  const arm = (action: string, element: HTMLElement) => {
    const entry: ArmedAction = {
      scopeKey,
      action,
      element,
      ref: (node) => {
        if (node === null) {
          return undefined;
        }
        const controller = new AbortController();
        const { signal } = controller;
        const release = () => setArmed((current) => (current === entry ? null : current));
        const doc = node.ownerDocument;
        const view = doc.defaultView ?? window;
        doc.addEventListener(
          'pointerdown',
          (event) => {
            if (event.target instanceof Node && !node.contains(event.target)) {
              release();
            }
          },
          { capture: true, signal },
        );
        view.addEventListener(
          'keydown',
          (event) => {
            if (event.key !== 'Escape') {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            release();
          },
          { capture: true, signal },
        );
        view.addEventListener('blur', release, { signal });
        const timeout = window.setTimeout(release, CONFIRM_TIMEOUT_MS);
        return () => {
          controller.abort();
          window.clearTimeout(timeout);
          release();
        };
      },
    };
    setArmed(entry);
  };

  const disarm = () => {
    setArmed(null);
  };

  const trigger = (action: string, element: HTMLElement, onConfirm: () => void) => {
    if (active?.action === action && active.element === element) {
      setArmed(null);
      onConfirm();
    } else {
      arm(action, element);
    }
  };

  return {
    isArmed: (action: string) => active?.action === action,
    disarm,
    getRef: (action: string) => (active?.action === action ? active.ref : undefined),
    trigger,
    props: (action: string, onConfirm: () => void) => ({
      ref: active?.action === action ? active.ref : undefined,
      onClick: (event: MouseEvent<HTMLElement>) => {
        trigger(action, event.currentTarget, onConfirm);
      },
      onBlur: disarm,
    }),
  };
}
