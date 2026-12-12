import { createContext } from 'react';
import type { TooltipActionsRef } from './tooltip-shared';

export const TooltipHoverContext = createContext<TooltipActionsRef | null>(null);
