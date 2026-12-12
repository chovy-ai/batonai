import { type ComponentProps, createContext } from 'react';

export type BatonIconWeight = 'regular' | 'bold' | 'duotone' | 'fill';

export interface BatonIconContextValue {
  readonly size?: number | string;
  readonly weight?: BatonIconWeight;
  readonly color?: string;
  readonly mirrored?: boolean;
}

export const BatonIconContext = createContext<BatonIconContextValue>({});

export interface BatonIconProps extends Omit<ComponentProps<'svg'>, 'color'> {
  readonly size?: number | string;
  readonly weight?: BatonIconWeight;
  readonly color?: string;
  readonly mirrored?: boolean;
}
