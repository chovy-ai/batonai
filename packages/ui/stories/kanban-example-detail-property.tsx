import { usePersistCallback } from '@batonai/ui';
import { Button, Command, type CommandOption, PropertyRow } from '@batonai/ui/components';
import { Check } from '@batonai/ui/icons';
import { memo, type ReactNode, useState } from 'react';
import { dateLabel } from './kanban-example-data';
import { KanbanExampleDateOptions } from './kanban-example-date-options';

interface KanbanExampleDetailPropertyProps {
  label: string;
  value?: string;
  icon?: ReactNode;
  readOnly: boolean;
  options?: readonly CommandOption[];
  kind?: 'choice' | 'search' | 'date';
  onChange: (value: string | undefined) => void;
}

export const KanbanExampleDetailProperty = memo(function KanbanExampleDetailProperty({
  label,
  value,
  icon,
  readOnly,
  options = [],
  kind = 'choice',
  onChange,
}: KanbanExampleDetailPropertyProps) {
  const [open, setOpen] = useState(false);
  const select = usePersistCallback((next?: string) => {
    onChange(next || undefined);
    setOpen(false);
  });
  const display =
    kind === 'date' && value
      ? dateLabel(value)
      : (options.find((option) => option.value === (value ?? ''))?.label ?? value);

  return (
    <PropertyRow
      label={label}
      value={display}
      icon={icon}
      density="compact"
      readOnly={readOnly}
      open={open}
      onOpenChange={setOpen}
      editor={
        kind === 'date' ? (
          <KanbanExampleDateOptions label={label} value={value} onSelect={select} />
        ) : kind === 'search' ? (
          <div className="w-63.5">
            <Command
              label={`搜索${label}`}
              options={options}
              selectedValue={value ?? ''}
              onSelect={select}
            />
          </div>
        ) : (
          <div className="grid w-43.5 gap-0.5 p-1 [&>button]:h-7.5 [&>button]:justify-start [&>button]:gap-2">
            {options.map((option) => (
              <Button
                key={option.value}
                size="xs"
                variant="ghost"
                aria-pressed={(value ?? '') === option.value}
                onClick={() => select(option.value)}
              >
                {option.icon}
                <span className="flex-1 text-left">{option.label}</span>
                {(value ?? '') === option.value && <Check aria-hidden="true" />}
              </Button>
            ))}
          </div>
        )
      }
    />
  );
});
