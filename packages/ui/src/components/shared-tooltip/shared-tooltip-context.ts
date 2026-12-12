import { createContext, type ReactNode } from 'react';
import type { SafePolygonSide } from '../../lib/safe-polygon';

export interface SharedTooltipContent {
  readonly content: ReactNode;
  readonly side?: SafePolygonSide;
  readonly align?: 'start' | 'center' | 'end';
  readonly sideOffset?: number;
  readonly className?: string;
  readonly delay?: number;
}

export interface SharedTooltipState extends SharedTooltipContent {
  readonly anchor: HTMLElement;
}

export interface SharedTooltipApi {
  readonly open: (state: SharedTooltipState) => void;
  readonly close: (anchor?: HTMLElement) => void;
  readonly activeAnchor: HTMLElement | null;
}

export const SharedTooltipContext = createContext<SharedTooltipApi | null>(null);
