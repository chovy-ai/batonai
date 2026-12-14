import { memo } from 'react';
import { Zap } from '../../icons';

export interface FastBoltProps {
  readonly ultra?: boolean;
}

export const FastBolt = memo(function FastBolt({ ultra = false }: FastBoltProps) {
  if (!ultra) {
    return (
      <Zap
        aria-hidden="true"
        data-composer-control-icon="true"
        className="size-3 shrink-0 fill-current"
      />
    );
  }
  return (
    <span aria-hidden="true" className="relative inline-flex h-3 w-3.75 shrink-0">
      <Zap className="absolute top-0 left-0.75 size-3" />
      <Zap
        strokeWidth={4}
        className="absolute top-0 left-0 size-3 fill-current stroke-(--baton-composer-glass-surface) [paint-order:stroke]"
      />
    </span>
  );
});
