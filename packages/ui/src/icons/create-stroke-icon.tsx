import { memo, useContext } from 'react';
import { cn } from '../lib/cn';
import { BatonIconContext, type BatonIconProps, type BatonIconWeight } from './baton-icon-context';

export type StrokePrimitive =
  | readonly ['path', { readonly d: string; readonly fillOnDuotone?: boolean }]
  | readonly [
      'circle',
      { readonly cx: string; readonly cy: string; readonly r: string; readonly fill?: string },
    ]
  | readonly [
      'rect',
      {
        readonly x: string;
        readonly y: string;
        readonly width: string;
        readonly height: string;
        readonly rx?: string;
        readonly ry?: string;
      },
    ]
  | readonly [
      'line',
      { readonly x1: string; readonly y1: string; readonly x2: string; readonly y2: string },
    ]
  | readonly ['polyline', { readonly points: string }]
  | readonly ['polygon', { readonly points: string }]
  | readonly [
      'ellipse',
      { readonly cx: string; readonly cy: string; readonly rx: string; readonly ry: string },
    ];

interface CreateStrokeIconOptions {
  readonly mirrored?: boolean;
  /** Optional explicit evenodd fill path rendered behind strokes when weight="duotone". */
  readonly duotoneFillPath?: string;
}

function isClosedPath(d: string): boolean {
  return /[zZ]\s*$/.test(d);
}

function isClosedPrimitive(primitive: StrokePrimitive, forDuotone: boolean): boolean {
  const [tag, attrs] = primitive;
  if (tag === 'circle' || tag === 'rect' || tag === 'polygon' || tag === 'ellipse') {
    return true;
  }
  if (tag === 'path') {
    return forDuotone ? (attrs.fillOnDuotone ?? isClosedPath(attrs.d)) : isClosedPath(attrs.d);
  }
  return false;
}

function resolvePrimitiveFill(
  primitive: StrokePrimitive,
  weight: BatonIconWeight,
  hasExplicitDuotoneFill: boolean,
): { fill?: string; fillOpacity?: number } {
  if (weight === 'fill' && isClosedPrimitive(primitive, false)) {
    return { fill: 'currentColor' };
  }
  if (weight === 'duotone' && !hasExplicitDuotoneFill && isClosedPrimitive(primitive, true)) {
    return { fill: 'currentColor', fillOpacity: 0.14 };
  }
  return {};
}

function renderStrokePrimitives(
  primitives: readonly StrokePrimitive[],
  weight: BatonIconWeight,
  hasExplicitDuotoneFill: boolean,
) {
  return primitives.map((primitive, index) => {
    const key = `${primitive[0]}-${index}`;
    const [tag, attrs] = primitive;
    const { fill, fillOpacity } = resolvePrimitiveFill(primitive, weight, hasExplicitDuotoneFill);

    switch (tag) {
      case 'path':
        return <path key={key} d={attrs.d} fill={fill} fillOpacity={fillOpacity} />;
      case 'circle':
        return (
          <circle
            key={key}
            cx={attrs.cx}
            cy={attrs.cy}
            r={attrs.r}
            fill={attrs.fill ?? fill}
            fillOpacity={attrs.fill ? undefined : fillOpacity}
          />
        );
      case 'rect':
        return (
          <rect
            key={key}
            x={attrs.x}
            y={attrs.y}
            width={attrs.width}
            height={attrs.height}
            rx={attrs.rx}
            ry={attrs.ry}
            fill={fill}
            fillOpacity={fillOpacity}
          />
        );
      case 'line':
        return <line key={key} x1={attrs.x1} y1={attrs.y1} x2={attrs.x2} y2={attrs.y2} />;
      case 'polyline':
        return <polyline key={key} points={attrs.points} />;
      case 'polygon':
        return <polygon key={key} points={attrs.points} fill={fill} fillOpacity={fillOpacity} />;
      case 'ellipse':
        return (
          <ellipse
            key={key}
            cx={attrs.cx}
            cy={attrs.cy}
            rx={attrs.rx}
            ry={attrs.ry}
            fill={fill}
            fillOpacity={fillOpacity}
          />
        );
      default:
        return null;
    }
  });
}

export function createStrokeIcon(
  name: string,
  primitives: readonly StrokePrimitive[],
  options?: CreateStrokeIconOptions,
) {
  const IconComponent = memo(function BatonStrokeIcon({
    size,
    weight,
    color,
    mirrored,
    strokeWidth,
    className,
    ...props
  }: BatonIconProps) {
    const ctx = useContext(BatonIconContext);
    const resolvedSize = size ?? ctx.size ?? 24;
    const resolvedWeight = weight ?? ctx.weight ?? 'regular';
    const resolvedColor = color ?? ctx.color ?? 'currentColor';
    const resolvedMirrored = mirrored ?? ctx.mirrored ?? options?.mirrored ?? false;
    const resolvedStrokeWidth = strokeWidth ?? (resolvedWeight === 'bold' ? 2.4 : 2);
    const duotonePath = resolvedWeight === 'duotone' ? options?.duotoneFillPath : undefined;

    const content = (
      <>
        {duotonePath && (
          <path
            d={duotonePath}
            fill="currentColor"
            fillOpacity={0.14}
            fillRule="evenodd"
            stroke="none"
          />
        )}
        {renderStrokePrimitives(primitives, resolvedWeight, Boolean(duotonePath))}
      </>
    );

    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={resolvedSize}
        height={resolvedSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke={resolvedColor}
        strokeWidth={resolvedStrokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-icon={name}
        className={cn('shrink-0', className)}
        {...props}
      >
        {resolvedMirrored ? <g transform="translate(24 0) scale(-1 1)">{content}</g> : content}
      </svg>
    );
  });
  IconComponent.displayName = name;
  return IconComponent;
}
