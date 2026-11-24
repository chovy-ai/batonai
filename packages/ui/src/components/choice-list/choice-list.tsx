import { RadioGroup as Primitive } from 'radix-ui';
import { type ComponentProps, memo, useId } from 'react';
import { Check } from '../../icons';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { TruncatedText } from '../truncated-text/truncated-text';

interface ChoiceOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface ChoiceListProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'value' | 'defaultValue' | 'onValueChange' | 'disabled' | 'name' | 'required'
  > {
  label: string;
  options: readonly ChoiceOption[];
}

export const ChoiceList = memo(function ChoiceList({ label, options, ...props }: ChoiceListProps) {
  const labelId = useId();

  return (
    <Primitive.Root
      {...props}
      orientation="vertical"
      aria-labelledby={labelId}
      data-slot="choice-list"
      className="grid min-w-0 gap-1"
    >
      <span id={labelId} className="px-2 text-label font-medium">
        {label}
      </span>
      <div className="grid">
        <TooltipProvider>
          {options.map(({ value, label, disabled }) => (
            <Primitive.Item
              key={value}
              value={value}
              disabled={disabled}
              className="flex min-h-8 min-w-0 cursor-default items-center gap-2 rounded-md px-2 py-1 text-left text-label focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring enabled:hover:bg-muted disabled:opacity-50 data-[state=checked]:bg-selection data-[state=checked]:font-medium enabled:data-[state=checked]:hover:bg-selection-hover"
            >
              <TruncatedText text={label} focusable={false} />
              <span aria-hidden="true" className="ms-auto w-4 shrink-0 text-link">
                <Primitive.Indicator asChild>
                  <Check size={14} />
                </Primitive.Indicator>
              </span>
            </Primitive.Item>
          ))}
        </TooltipProvider>
      </div>
    </Primitive.Root>
  );
});
