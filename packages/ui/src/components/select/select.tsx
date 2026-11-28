import { Select as Primitive } from 'radix-ui';
import { type AriaAttributes, type ComponentProps, memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, ChevronDown, X } from '../../icons';
import { cn } from '../../lib/cn';
import type { FieldSize } from '../shared/field-style';
import { floatingMenuStyle, menuItemStyle } from '../shared/overlay-styles';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { type SelectAppearance, selectTriggerClass } from './select-style';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  icon?: ReactNode;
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
  /** Overrides the selected option's label in the trigger. */
  selectedLabel?: ReactNode;
  /** Displays a decorative icon for the current value. Include the value in the accessible label. */
  selectedIcon?: ReactNode;
  /** Supplementary selected-value metadata, aligned before the disclosure indicator. */
  selectedSuffix?: ReactNode;
  size?: FieldSize;
  appearance?: SelectAppearance;
  leadingIcon?: ReactNode;
  showChevron?: boolean;
  clearLabel?: string;
  onClear?: () => void;
}

const chevronSize = {
  field: 13,
  toolbar: 12,
  heading: 20,
  directory: 13,
  tray: 13,
  pill: 12,
  inline: 13,
  actor: 12,
} satisfies Record<NonNullable<SelectProps['appearance']>, number>;

export const Select = memo(function Select({
  id,
  options,
  placeholder,
  selectedLabel,
  selectedIcon,
  selectedSuffix,
  size = 'default',
  appearance = 'field',
  leadingIcon,
  showChevron,
  clearLabel,
  onClear,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  ...props
}: SelectProps) {
  const t = useTranslator(uiMessages);
  const displayChevron =
    showChevron ?? (appearance !== 'toolbar' && appearance !== 'inline' && appearance !== 'pill');
  const trigger = (
    <Primitive.Trigger
      id={id}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      data-slot="select"
      className={selectTriggerClass(appearance, size, displayChevron, Boolean(onClear))}
    >
      {leadingIcon}
      <Primitive.Value placeholder={placeholder ?? t('selectPlaceholder')}>
        {selectedIcon ? (
          <span aria-hidden="true" className="flex items-center [&>svg]:size-4">
            {selectedIcon}
          </span>
        ) : (
          selectedLabel
        )}
      </Primitive.Value>
      {selectedSuffix && <span className="ml-auto shrink-0">{selectedSuffix}</span>}
      {displayChevron && (
        <Primitive.Icon asChild>
          <ChevronDown
            size={chevronSize[appearance]}
            className={cn(
              'shrink-0',
              appearance === 'heading' ? 'mt-px ml-0.5 opacity-75' : 'text-muted-foreground',
            )}
            weight={appearance === 'heading' ? 'bold' : undefined}
            aria-hidden="true"
          />
        </Primitive.Icon>
      )}
    </Primitive.Trigger>
  );

  return (
    <Primitive.Root {...props}>
      {onClear && appearance === 'pill' ? (
        <span className="inline-flex max-w-full rounded-(--baton-radius-stream-control) bg-(--baton-task-create-property-fill) ring-shadow-control">
          {trigger}
          <button
            type="button"
            aria-label={clearLabel}
            disabled={props.disabled}
            onClick={onClear}
            className="inline-flex h-7 w-6.75 shrink-0 items-center justify-center rounded-r-(--baton-radius-stream-control) text-muted-foreground hover:bg-selection focus-visible:ring-shadow-task-selection focus-visible:outline-none"
          >
            <X size={12} strokeWidth={1.85} aria-hidden="true" className="-translate-x-[1.5px]" />
          </button>
        </span>
      ) : selectedIcon && ariaLabel ? (
        <TooltipProvider>
          <Tooltip content={ariaLabel}>{trigger}</Tooltip>
        </TooltipProvider>
      ) : (
        trigger
      )}
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            floatingMenuStyle,
            'flex max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) max-w-(--radix-select-content-available-width) flex-col',
          )}
        >
          <Primitive.Viewport className="baton-scrollbar min-h-0 overscroll-contain">
            {options.map(({ value, label, disabled, icon }) => (
              <Primitive.Item
                key={value}
                value={value}
                disabled={disabled}
                className={cn(
                  menuItemStyle,
                  'data-[state=checked]:bg-selection data-[state=checked]:data-highlighted:bg-selection-hover',
                )}
              >
                {icon && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground [&>svg]:size-4"
                  >
                    {icon}
                  </span>
                )}
                <Primitive.ItemText>{label}</Primitive.ItemText>
                <Primitive.ItemIndicator className="ml-auto text-link">
                  <Check size={14} aria-hidden="true" />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
