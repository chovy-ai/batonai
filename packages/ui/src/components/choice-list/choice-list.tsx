import { RadioGroup as Primitive } from 'radix-ui';
import { type ComponentProps, memo, useId } from 'react';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';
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
  meta?: string;
  density?: 'default' | 'compact';
  headerDivider?: boolean;
  options: readonly ChoiceOption[];
}

export const ChoiceList = memo(function ChoiceList({
  label,
  meta,
  density = 'default',
  headerDivider = false,
  options,
  ...props
}: ChoiceListProps) {
  const labelId = useId();
  const compact = density === 'compact';

  return (
    <Primitive.Root
      {...props}
      orientation="vertical"
      aria-labelledby={labelId}
      data-slot="choice-list"
      className={cn('grid min-w-0', compact ? 'gap-0' : 'gap-1')}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-2',
          headerDivider
            ? 'h-8.5 ring-shadow-divider-bottom px-3 pb-px'
            : compact
              ? 'px-2.5 pt-1.5 pb-0.5'
              : 'px-2',
        )}
      >
        <span
          id={labelId}
          className={cn(
            'truncate',
            compact
              ? 'translate-y-[0.5px] text-compact-label font-normal text-muted-foreground'
              : 'text-label font-medium',
          )}
        >
          {label}
        </span>
        {meta && (
          <span className="translate-y-[0.5px] truncate text-micro text-muted-foreground/80">
            {meta}
          </span>
        )}
      </div>
      <div
        className={cn('grid', headerDivider ? 'gap-px p-1' : compact ? 'gap-0.5 px-1 pb-1' : '')}
      >
        <TooltipProvider>
          {options.map(({ value, label, disabled }) => (
            <Primitive.Item
              key={value}
              value={value}
              disabled={disabled}
              className={cn(
                'flex min-w-0 cursor-default items-center gap-2 rounded-md px-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring enabled:hover:bg-hover disabled:opacity-50 data-[state=checked]:bg-selection data-[state=checked]:font-medium data-[state=checked]:text-foreground enabled:data-[state=checked]:hover:bg-selection-hover',
                compact
                  ? 'min-h-6 py-0.5 text-caption text-muted-foreground'
                  : 'min-h-8 py-1 text-label',
              )}
            >
              <TruncatedText text={label} focusable={false} />
              <span
                aria-hidden="true"
                className={cn(
                  'ms-auto flex shrink-0 items-center justify-center',
                  compact ? 'w-3.5 text-foreground' : 'w-4 text-link',
                )}
              >
                <Primitive.Indicator asChild>
                  <Check size={compact ? 12 : 14} />
                </Primitive.Indicator>
              </span>
            </Primitive.Item>
          ))}
        </TooltipProvider>
      </div>
    </Primitive.Root>
  );
});
