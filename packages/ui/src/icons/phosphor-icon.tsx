import type { IconProps, Icon as PhosphorIcon } from '@phosphor-icons/react';
import { memo } from 'react';

export type BatonIconProps = IconProps;

interface CreateIconOptions {
  readonly mirrored?: boolean;
}

export function createPhosphorIcon(Icon: PhosphorIcon, name: string, options?: CreateIconOptions) {
  const Wrapped = memo(function BatonIcon({ size = 24, mirrored, ...props }: BatonIconProps) {
    return (
      <Icon {...props} size={size} mirrored={mirrored ?? options?.mirrored} data-icon={name} />
    );
  });
  Wrapped.displayName = name;
  return Wrapped;
}
