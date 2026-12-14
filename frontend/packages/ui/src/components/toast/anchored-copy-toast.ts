import type { RefObject } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { anchoredToastManager } from './toast-store';

export const ANCHORED_COPY_TOAST_TIMEOUT_MS = 1000;

export function showAnchoredCopyErrorToast(
  ref: RefObject<HTMLButtonElement | null>,
  error: Error,
): void {
  anchoredToastManager.add({
    title: uiMessages.t('copyFailed'),
    description: error.message,
    type: 'error',
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
    positionerProps: ref.current ? { anchor: ref.current } : undefined,
  });
}
