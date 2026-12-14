import { createContext } from 'react';
import type { PopupActionsRef } from './open-popups-shared';

export const PopupActionsContext = createContext<PopupActionsRef | null>(null);
