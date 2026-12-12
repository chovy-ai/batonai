import { DayPicker } from '@daypicker/react';
import { type ComponentProps, memo, type ReactElement, useMemo } from 'react';
import { useLocale } from '../../i18n/use-i18n';
import { ChevronLeft, ChevronRight, ChevronsUpDown } from '../../icons';
import { cn } from '../../lib/cn';

const buttonClassNames =
  "relative flex size-(--cell-size) text-base sm:text-sm items-center justify-center rounded-lg text-foreground not-in-data-selected:hover:bg-accent disabled:pointer-events-none disabled:opacity-64 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0";

const defaultComponents = {
  Chevron: ({
    className,
    orientation,
    ...props
  }: {
    className?: string;
    orientation?: 'left' | 'right' | 'up' | 'down';
  }): ReactElement => {
    if (orientation === 'left') {
      return (
        <ChevronLeft className={cn(className, 'rtl:rotate-180')} {...props} aria-hidden="true" />
      );
    }
    if (orientation === 'right') {
      return (
        <ChevronRight className={cn(className, 'rtl:rotate-180')} {...props} aria-hidden="true" />
      );
    }
    return <ChevronsUpDown className={className} {...props} aria-hidden="true" />;
  },
};

function localizedFormatters(locale: string | undefined, timeZone: string | undefined) {
  const calendar = 'gregory';
  const caption = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    calendar,
    timeZone,
  });
  const monthDropdown = new Intl.DateTimeFormat(locale, { month: 'short', calendar, timeZone });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone });
  const formatters = {
    formatCaption: (month: Date) => caption.format(month),
    formatMonthDropdown: (month: Date) => monthDropdown.format(month),
  };
  if (weekday.resolvedOptions().locale.startsWith('en')) {
    return formatters;
  }
  return { ...formatters, formatWeekdayName: (day: Date) => weekday.format(day) };
}

const baseDayPickerEntries: ReadonlyArray<readonly [string, string]> = [
  ['button_next', buttonClassNames],
  ['button_previous', buttonClassNames],
  ['caption_label', 'text-base sm:text-sm font-medium flex items-center gap-2 h-full'],
  ['day', 'size-(--cell-size) text-sm py-px'],
  [
    'day_button',
    cn(
      'forced-colors:in-data-selected:bg-[Highlight]! forced-colors:in-data-selected:text-[HighlightText]! forced-colors:in-data-selected:forced-color-adjust-none',
      buttonClassNames,
      'in-data-disabled:pointer-events-none in-[.range-middle]:rounded-none in-[.range-end:not(.range-start)]:rounded-s-none in-[.range-start:not(.range-end)]:rounded-e-none in-[.range-middle]:in-data-selected:bg-accent in-data-selected:bg-primary in-[.range-middle]:in-data-selected:text-foreground in-data-disabled:text-muted-foreground/72 in-data-outside:text-muted-foreground/72 in-data-selected:in-data-outside:text-primary-foreground in-data-selected:text-primary-foreground in-data-disabled:line-through outline-none in-[[data-selected]:not(.range-middle)]:transition-[border-radius,box-shadow] focus-visible:z-1 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50',
    ),
  ],
  ['dropdown', 'absolute bg-popover inset-0 opacity-0'],
  [
    'dropdown_root',
    "relative has-focus:border-ring has-focus:ring-ring/50 has-focus:ring-[3px] has-focus:ring-inset border border-input shadow-xs/5 rounded-lg px-[calc(--spacing(3)-1px)] h-9 sm:h-8 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:-me-1",
  ],
  [
    'dropdowns',
    'w-full flex items-center text-base sm:text-sm justify-center h-(--cell-size) gap-1.5 *:[span]:font-medium',
  ],
  ['hidden', 'invisible'],
  ['month', 'w-full'],
  [
    'month_caption',
    'relative mx-(--cell-size) px-1 mb-1 flex h-(--cell-size) items-center justify-center z-2',
  ],
  ['months', 'relative flex flex-col sm:flex-row gap-2'],
  ['nav', 'absolute top-0 flex w-full justify-between z-1'],
  [
    'outside',
    'text-muted-foreground data-selected:bg-accent/50 data-selected:text-muted-foreground',
  ],
  ['range_end', 'range-end'],
  ['range_middle', 'range-middle'],
  ['range_start', 'range-start'],
  [
    'today',
    cn(
      '*:after:pointer-events-none *:after:absolute *:after:bottom-1 *:after:start-1/2 *:after:z-1 *:after:size-[3px] *:after:-translate-x-1/2 *:after:rounded-full *:after:bg-primary [&[data-selected]:not(.range-middle)>*]:after:bg-background [&[data-disabled]>*]:after:bg-foreground/30',
      'forced-colors:*:after:bg-[CanvasText]! forced-colors:[&[data-selected]>*]:after:bg-[HighlightText]!',
    ),
  ],
  ['week_number', 'size-(--cell-size) p-0 text-xs font-medium text-muted-foreground/72'],
  ['weekday', 'size-(--cell-size) p-0 text-xs font-medium text-muted-foreground/72'],
];

export const Calendar = memo(function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  components: userComponents,
  formatters: userFormatters,
  labels: userLabels,
  mode = 'single',
  timeZone,
  ...props
}: ComponentProps<typeof DayPicker>): ReactElement {
  const locale = useLocale();
  const localized = useMemo(() => localizedFormatters(locale, timeZone), [locale, timeZone]);
  const mergedClassNames = useMemo(() => {
    const userMap = classNames as Record<string, string | undefined> | undefined;
    return Object.fromEntries(
      baseDayPickerEntries.map(([key, baseClass]) => [
        key,
        userMap?.[key] ? cn(baseClass, userMap[key]) : baseClass,
      ]),
    );
  }, [classNames]);

  const mergedComponents = useMemo(
    () => ({ ...defaultComponents, ...userComponents }),
    [userComponents],
  );
  const mergedFormatters = useMemo(
    () => ({ ...localized, ...userFormatters }),
    [localized, userFormatters],
  );
  const mergedLabels = useMemo(
    () => ({ labelGrid: localized.formatCaption, ...userLabels }),
    [localized, userLabels],
  );

  const dayPickerProps = {
    className: cn('w-fit [--cell-size:--spacing(10)] sm:[--cell-size:--spacing(9)]', className),
    classNames: mergedClassNames,
    components: mergedComponents,
    'data-slot': 'calendar',
    formatters: mergedFormatters,
    labels: mergedLabels,
    mode,
    showOutsideDays,
    timeZone,
    ...props,
  };

  return <DayPicker {...(dayPickerProps as ComponentProps<typeof DayPicker>)} />;
});
