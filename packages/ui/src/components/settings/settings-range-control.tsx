import { Slider as SliderPrimitive } from '@base-ui/react/slider';
import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';

export interface SettingsRangeControlProps {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly unit?: string;
  readonly ariaLabel: string;
  readonly onValueChange: (value: number) => void;
  readonly className?: string;
}

export const SettingsRangeControl = memo(function SettingsRangeControl({
  value,
  min,
  max,
  step = 1,
  unit = '%',
  ariaLabel,
  onValueChange,
  className,
}: SettingsRangeControlProps) {
  const handleValueChange = usePersistCallback((next: number) => {
    if (Number.isFinite(next)) {
      onValueChange(next);
    }
  });

  return (
    <div
      data-slot="settings-range-control"
      className={cn('flex w-48 items-center gap-3', className)}
    >
      <output className="w-11 shrink-0 text-end font-mono text-xs text-muted-foreground tabular-nums">
        {value}
        {unit}
      </output>
      <SliderPrimitive.Root
        aria-label={ariaLabel}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={handleValueChange}
        className="flex min-w-0 flex-1 items-center py-2"
      >
        <SliderPrimitive.Control className="flex w-full cursor-pointer items-center touch-none select-none">
          <SliderPrimitive.Track className="relative h-1.5 w-full rounded-full bg-muted">
            <SliderPrimitive.Indicator className="h-full rounded-full bg-primary" />
            <SliderPrimitive.Thumb className="size-3.5 rounded-full border border-primary bg-background shadow-xs transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-dragging:scale-110" />
          </SliderPrimitive.Track>
        </SliderPrimitive.Control>
      </SliderPrimitive.Root>
    </div>
  );
});
