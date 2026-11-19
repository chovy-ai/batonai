import { Progress as Primitive } from 'radix-ui';
import { memo } from 'react';

interface ProgressProps {
  label: string;
  value?: number | null;
  max?: number;
}

export const Progress = memo(function Progress({ label, value, max = 100 }: ProgressProps) {
  const maximum = Number.isFinite(max) && max > 0 ? max : 100;
  const current =
    value != null && Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : null;
  const percent = current === null ? null : (current / maximum) * 100;

  return (
    <div className="grid gap-2" data-slot="progress">
      <div className="flex justify-between gap-2 text-label">
        <span>{label}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground" aria-hidden="true">
          {percent === null ? '进行中…' : `${Math.round(percent)}%`}
        </span>
      </div>
      <Primitive.Root
        aria-label={label}
        max={maximum}
        value={current}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <Primitive.Indicator
          className="h-full rounded-full bg-brand motion-safe:transition-[width] data-[state=indeterminate]:w-1/3 motion-safe:data-[state=indeterminate]:animate-[baton-indeterminate_1.5s_ease-in-out_infinite]"
          style={percent === null ? undefined : { width: `${percent}%` }}
        />
      </Primitive.Root>
    </div>
  );
});
