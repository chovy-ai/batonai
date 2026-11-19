import { Select as Primitive } from 'radix-ui';
import { type AriaAttributes, type ComponentProps, memo } from 'react';
import { Check, ChevronDown, ChevronUp } from '../icons';
import { cn } from '../lib/cn';
import { fieldStyle } from './field-style';
import { floatingMenuStyle, menuItemStyle } from './overlay-styles';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps
  extends Pick<
      AriaAttributes,
      'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-invalid'
    >,
    ComponentProps<typeof Primitive.Root> {
  id?: string;
  options: readonly SelectOption[];
  placeholder?: string;
  size?: 'sm' | 'default' | 'lg';
}

const heights = {
  sm: 'h-(--baton-control-height-sm)',
  default: 'h-(--baton-control-height-md)',
  lg: 'h-(--baton-control-height-lg)',
};

export const Select = memo(function Select({
  id,
  options,
  placeholder = '请选择',
  size = 'default',
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  ...props
}: SelectProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        data-slot="select"
        className={cn(
          fieldStyle,
          heights[size],
          'flex items-center justify-between gap-2 text-left data-placeholder:text-muted-foreground [&>span]:truncate',
        )}
      >
        <Primitive.Value placeholder={placeholder} />
        <Primitive.Icon asChild>
          <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={4}
          className={cn(
            floatingMenuStyle,
            'min-w-(--radix-select-trigger-width) max-w-(--radix-select-content-available-width)',
          )}
        >
          <Primitive.ScrollUpButton className="flex justify-center">
            <ChevronUp size={14} aria-hidden="true" />
          </Primitive.ScrollUpButton>
          <Primitive.Viewport>
            {options.map(({ value, label, disabled }) => (
              <Primitive.Item
                key={value}
                value={value}
                disabled={disabled}
                className={menuItemStyle}
              >
                <Primitive.ItemText>{label}</Primitive.ItemText>
                <Primitive.ItemIndicator className="ml-auto">
                  <Check size={14} aria-hidden="true" />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
          <Primitive.ScrollDownButton className="flex justify-center">
            <ChevronDown size={14} aria-hidden="true" />
          </Primitive.ScrollDownButton>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
