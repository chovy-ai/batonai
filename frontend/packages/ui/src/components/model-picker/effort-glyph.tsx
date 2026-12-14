import { memo, useMemo } from 'react';
import { effortBarHeights } from './effort-glyph-helpers';

const GLYPH_HEIGHT_SM = 14;
const GLYPH_HEIGHT_XS = 12;
const BASELINE_INSET = 2;

export interface EffortGlyphProps {
  readonly count: number;
  readonly filled: number;
  readonly size?: 'sm' | 'xs';
}

export const EffortGlyph = memo(function EffortGlyph({
  count,
  filled,
  size = 'sm',
}: EffortGlyphProps) {
  const height = size === 'xs' ? GLYPH_HEIGHT_XS : GLYPH_HEIGHT_SM;
  const step = 4;
  const width = step * count - 2;
  const maxBar = height - BASELINE_INSET;
  const bars = useMemo(() => effortBarHeights(count, maxBar), [count, maxBar]);
  const svgStyle = useMemo(() => ({ width, height }), [height, width]);

  if (count <= 0) {
    return null;
  }

  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={svgStyle}
      className="shrink-0 text-current"
      data-composer-effort-glyph="true"
      data-composer-control-icon="true"
    >
      {bars.map((barHeight, index) => {
        const x = index * step;
        return (
          <rect
            key={x}
            x={x}
            y={maxBar - barHeight}
            width={2}
            height={barHeight}
            fill="currentColor"
            opacity={index < filled ? 1 : 0.4}
          />
        );
      })}
    </svg>
  );
});
