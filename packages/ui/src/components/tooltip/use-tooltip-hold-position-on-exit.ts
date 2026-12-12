import { use } from 'react';
import { TooltipScrollContext } from './tooltip-scroll-context';

export const useTooltipHoldPositionOnExit = () =>
  use(TooltipScrollContext)?.holdPositionOnExit ?? false;
