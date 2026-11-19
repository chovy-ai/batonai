import { RadioGroup as Primitive } from 'radix-ui';
import { type ComponentProps, memo, useId } from 'react';
import { cn } from '../../lib/cn';
import { Label } from '../label/label';

interface RadioOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface RadioGroupProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'value' | 'defaultValue' | 'onValueChange' | 'disabled' | 'name' | 'required' | 'orientation'
  > {
  label: string;
  options: readonly RadioOption[];
}

export const RadioGroup = memo(function RadioGroup({
  label,
  options,
  orientation = 'vertical',
  disabled,
  ...props
}: RadioGroupProps) {
  const id = useId();
  return (
    <Primitive.Root
      {...props}
      disabled={disabled}
      orientation={orientation}
      aria-labelledby={id}
      data-slot="radio-group"
      className="grid gap-2"
    >
      <span id={id} className="text-label font-medium">
        {label}
      </span>
      <div className={cn('flex gap-3', orientation === 'horizontal' ? 'flex-wrap' : 'flex-col')}>
        {options.map((option, index) => {
          const optionId = `${id}-${index}`;
          return (
            <div
              key={option.value}
              className={cn(
                'flex items-center gap-2',
                (disabled || option.disabled) && 'text-muted-foreground',
              )}
            >
              <Primitive.Item
                value={option.value}
                id={optionId}
                disabled={option.disabled}
                className="flex size-4 shrink-0 items-center justify-center rounded-full border border-border bg-card hover:border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 data-[state=checked]:border-foreground"
              >
                <Primitive.Indicator className="size-2 rounded-full bg-foreground" />
              </Primitive.Item>
              <Label htmlFor={optionId}>{option.label}</Label>
            </div>
          );
        })}
      </div>
    </Primitive.Root>
  );
});
