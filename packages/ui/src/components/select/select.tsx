import { Select as Primitive } from 'radix-ui';
import { type AriaAttributes, type ComponentProps, memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { type FieldSize, fieldSizeStyle, fieldStyle } from '../shared/field-style';
import { floatingMenuStyle, menuItemStyle } from '../shared/overlay-styles';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';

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
  size?: FieldSize;
  appearance?: 'field' | 'toolbar' | 'heading' | 'directory' | 'tray' | 'pill' | 'inline';
  leadingIcon?: ReactNode;
  showChevron?: boolean;
}

const chevronSize = {
  field: 13,
  toolbar: 12,
  heading: 20,
  directory: 13,
  tray: 13,
  pill: 11,
  inline: 13,
} satisfies Record<NonNullable<SelectProps['appearance']>, number>;

export const Select = memo(function Select({
  id,
  options,
  placeholder,
  selectedLabel,
  selectedIcon,
  size = 'default',
  appearance = 'field',
  leadingIcon,
  showChevron,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  ...props
}: SelectProps) {
  const t = useTranslator(uiMessages);
  const displayChevron = showChevron ?? (appearance !== 'toolbar' && appearance !== 'inline');
  const trigger = (
    <Primitive.Trigger
      id={id}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      data-slot="select"
      className={cn(
        fieldStyle,
        appearance !== 'inline' && fieldSizeStyle[size],
        'flex items-center justify-between gap-2 text-left data-placeholder:text-muted-foreground [&>span]:truncate',
        appearance === 'field' && 'aria-expanded:bg-selection',
        appearance === 'toolbar' &&
          'w-auto max-w-full gap-1 rounded-md border-transparent bg-transparent shadow-none px-1.5 text-caption text-muted-foreground hover:bg-selection hover:text-foreground aria-expanded:bg-selection',
        appearance === 'toolbar' && displayChevron && 'gap-1.5 pr-0',
        appearance === 'tray' &&
          'w-auto max-w-full gap-1.5 rounded-md border border-transparent bg-transparent px-2 text-caption text-muted-foreground hover:border-divider hover:bg-tray-pill-active hover:text-foreground aria-expanded:border-divider aria-expanded:bg-tray-pill-active aria-expanded:text-foreground max-sm:text-caption',
        appearance === 'pill' &&
          'w-auto max-w-full gap-1 rounded-md border border-control bg-input px-2.5 text-micro font-medium text-foreground hover:bg-muted aria-expanded:bg-selection',
        appearance === 'inline' &&
          'h-auto w-auto max-w-full gap-1 rounded-sm border-0 bg-transparent p-0 text-caption shadow-none [&>span]:inline-flex hover:opacity-85 aria-expanded:opacity-85',
        appearance === 'heading' &&
          'inline-flex h-auto w-auto max-w-full justify-center gap-0.5 rounded-none border-0 bg-transparent p-0 align-baseline text-heading font-medium disabled:bg-transparent',
        appearance === 'directory' &&
          'w-auto max-w-full gap-2 rounded-md border-0 bg-transparent px-2 text-caption text-muted-foreground hover:bg-selection aria-expanded:bg-selection max-sm:text-caption',
      )}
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
      {selectedIcon && ariaLabel ? (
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
