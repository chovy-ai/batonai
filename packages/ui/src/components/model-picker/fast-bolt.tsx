import { memo } from 'react';
import { Zap } from '../../icons';

export interface FastBoltProps {
  readonly ultra?: boolean;
}

export const FastBolt = memo(function FastBolt({ ultra = false }: FastBoltProps) {
  if (!ultra) {
    return <Zap aria-hidden="true" className="size-3 shrink-0 fill-current" />;
  }
  return (
    <span aria-hidden="true" className="relative inline-flex h-3 w-4 shrink-0">
      <Zap className="absolute top-0 left-1 size-3" />
      <Zap
        strokeWidth={3.5}
        className="absolute top-0 left-0 size-3 fill-current stroke-card [paint-order:stroke]"
      />
    </span>
  );
});
