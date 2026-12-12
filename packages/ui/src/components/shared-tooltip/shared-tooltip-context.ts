import { createContext, type ReactNode } from 'react';
import type { SafePolygonSide } from '../../lib/safe-polygon';
import type { TooltipVariant } from '../tooltip/tooltip-popup';

export interface SharedTooltipContent {
  readonly content: ReactNode;
  readonly side?: SafePolygonSide;
  readonly align?: 'start' | 'center' | 'end';
  readonly sideOffset?: number;
  readonly variant?: TooltipVariant;
  readonly className?: string;
  readonly delay?: number;
}

export interface SharedTooltipState extends SharedTooltipContent {
  readonly anchor: HTMLElement;
}

export interface SharedTooltipApi {
  readonly open: (state: SharedTooltipState, options?: { readonly immediate?: boolean }) => void;
  readonly close: (anchor?: HTMLElement, options?: { readonly immediate?: boolean }) => void;
  readonly holdOpen: () => void;
  readonly activeAnchor: HTMLElement | null;
}

export const SharedTooltipContext = createContext<SharedTooltipApi | null>(null);
