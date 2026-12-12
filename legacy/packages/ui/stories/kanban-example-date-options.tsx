import { usePersistCallback } from '@batonai/ui';
import { Button, Calendar } from '@batonai/ui/components';
import { Check } from '@batonai/ui/icons';
import { memo } from 'react';
import { dateValue } from './kanban-example-data';

interface KanbanExampleDateOptionsProps {
  label: string;
  value?: string;
  onSelect: (value: string | undefined) => void;
}

export const KanbanExampleDateOptions = memo(function KanbanExampleDateOptions({
  label,
  value,
  onSelect,
}: KanbanExampleDateOptionsProps) {
  const selected = value ? new Date(`${value}T00:00:00`) : undefined;
  const select = usePersistCallback((date?: Date) => onSelect(date ? dateValue(date) : undefined));
  const clear = usePersistCallback(() => onSelect(undefined));

  return (
    <div>
      <div className="border-b border-border px-1 [&>button]:h-9 [&>button]:w-full [&>button]:justify-start [&>button]:text-muted-foreground">
        <Button variant="ghost" size="xs" onClick={clear}>
          <span className="flex-1 text-left">无{label}</span>
          {!value && <Check aria-hidden="true" />}
        </Button>
      </div>
      <div className="px-[7px] pt-1.5 pb-0.5">
        <Calendar
          mode="single"
          weekStartsOn={0}
          density="compact"
          defaultMonth={selected}
          selected={selected}
          onSelect={select}
        />
      </div>
    </div>
  );
});
