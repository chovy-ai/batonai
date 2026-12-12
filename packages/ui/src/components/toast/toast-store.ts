import { Toast } from '@base-ui/react/toast';

export interface ScopedToastData {
  readonly scopeKey?: string;
  readonly dismissAfterVisibleMs?: number;
  readonly expandableDetails?: string;
  readonly copyText?: string;
}

export const toastManager = Toast.createToastManager<ScopedToastData>();
export const anchoredToastManager = Toast.createToastManager<ScopedToastData>();

export function shouldHideToastForScope(
  toastScopeKey: string | undefined,
  activeScopeKey: string | undefined,
): boolean {
  if (!toastScopeKey) {
    return false;
  }
  return toastScopeKey !== activeScopeKey;
}
