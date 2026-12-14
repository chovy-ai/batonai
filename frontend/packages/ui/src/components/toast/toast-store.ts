import { Toast } from '@base-ui/react/toast';
import type { ReactNode } from 'react';

export type ToastActionVariant =
  | 'default'
  | 'destructive'
  | 'destructive-outline'
  | 'ghost'
  | 'link'
  | 'outline'
  | 'secondary';

export interface ScopedToastData {
  readonly scopeKey?: string;
  readonly dismissAfterVisibleMs?: number;
  readonly expandableDetails?: string;
  readonly copyText?: string;
  readonly tooltipStyle?: boolean;
  readonly onClose?: () => void;
  readonly actionLayout?: 'inline' | 'stacked-end';
  readonly actionVariant?: ToastActionVariant;
  readonly leadingIcon?: ReactNode;
  readonly hideCopyButton?: boolean;
}

type BaseToastManager = ReturnType<typeof Toast.createToastManager<ScopedToastData>>;
type ToastManagerListener = Parameters<BaseToastManager[' subscribe']>[0];
type ToastManagerEvent = Parameters<ToastManagerListener>[0];

function createBufferedToastManager(): BaseToastManager {
  const manager = Toast.createToastManager<ScopedToastData>();
  const listeners = new Set<ToastManagerListener>();
  const pending: ToastManagerEvent[] = [];
  manager[' subscribe']((event) => {
    if (listeners.size === 0) {
      pending.push(event);
      return;
    }
    for (const listener of listeners) {
      listener(event);
    }
  });
  return {
    ...manager,
    ' subscribe'(listener) {
      listeners.add(listener);
      for (const event of pending.splice(0)) {
        listener(event);
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const toastManager = createBufferedToastManager();
export const anchoredToastManager = createBufferedToastManager();

export function hasVisibleToastAction(actionProps: unknown): boolean {
  if (actionProps == null || typeof actionProps !== 'object' || !('children' in actionProps)) {
    return false;
  }
  const { children } = actionProps as { children?: unknown };
  return children != null && children !== false && children !== '';
}

export function shouldHideToastForScope(
  toastScopeKey: string | undefined,
  activeScopeKey: string | undefined,
): boolean {
  if (!toastScopeKey) {
    return false;
  }
  return toastScopeKey !== activeScopeKey;
}
