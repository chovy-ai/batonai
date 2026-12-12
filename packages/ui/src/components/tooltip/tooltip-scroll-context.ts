import { createContext } from 'react';
import type { TooltipHoverTracker } from './tooltip-shared';

export const TooltipScrollContext = createContext<{
  tracker: TooltipHoverTracker;
  holdPositionOnExit: boolean;
} | null>(null);
