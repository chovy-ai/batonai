import { use } from 'react';
import { TooltipScrollContext } from './tooltip-scroll-context';

export const useTooltipScrollTracker = () => use(TooltipScrollContext)?.tracker ?? null;
