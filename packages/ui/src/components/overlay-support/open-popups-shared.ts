import type { RefObject } from 'react';

export type PopupActionsRef = RefObject<{ close: () => void } | null>;

export const openPopups = new Set<{ actionsRef: PopupActionsRef }>();
