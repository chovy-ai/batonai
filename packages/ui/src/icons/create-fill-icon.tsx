import { memo, useContext } from 'react';
import { cn } from '../lib/cn';
import { BatonIconContext, type BatonIconProps } from './baton-icon-context';

export interface FillIconPaths {
  readonly regular: string;
  readonly duotoneFill?: string;
  readonly fill?: string;
}

interface CreateFillIconOptions {
  readonly mirrored?: boolean;
  readonly viewBox?: string;
}

export function createFillIcon(
  name: string,
  paths: FillIconPaths,
  options?: CreateFillIconOptions,
) {
  const viewBox = options?.viewBox ?? '0 0 256 256';
  const IconComponent = memo(function BatonFillIcon({
    size,
    weight,
    color,
    mirrored,
    className,
    ...props
  }: BatonIconProps) {
    const ctx = useContext(BatonIconContext);
    const resolvedSize = size ?? ctx.size ?? 24;
    const resolvedWeight = weight ?? ctx.weight ?? 'regular';
    const resolvedColor = color ?? ctx.color ?? 'currentColor';
    const resolvedMirrored = mirrored ?? ctx.mirrored ?? options?.mirrored ?? false;

    const mainPath = resolvedWeight === 'fill' && paths.fill ? paths.fill : paths.regular;
    const showDuotone = resolvedWeight === 'duotone' && Boolean(paths.duotoneFill);

    const content = (
      <>
        {showDuotone && <path d={paths.duotoneFill} opacity={0.2} />}
        <path d={mainPath} />
      </>
    );

    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={resolvedSize}
        height={resolvedSize}
        viewBox={viewBox}
        fill={resolvedColor}
        aria-hidden="true"
        data-icon={name}
        className={cn('shrink-0', className)}
        {...props}
      >
        {resolvedMirrored ? <g transform="translate(256 0) scale(-1 1)">{content}</g> : content}
      </svg>
    );
  });
  IconComponent.displayName = name;
  return IconComponent;
}
