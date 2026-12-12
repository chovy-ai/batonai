import { memo, useMemo } from 'react';
import {
  type ClassNames,
  DayPicker,
  type DayPickerProps,
  SelectionState,
  UI,
} from 'react-day-picker';
import { enUS, zhCN } from 'react-day-picker/locale';
import { useLocale } from '../../i18n/use-i18n';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '../../icons';
import { englishCalendarLabels } from './calendar-labels';

type CalendarProps = DayPickerProps & {
  density?: 'default' | 'compact';
  className?: never;
  classNames?: never;
  style?: never;
  styles?: never;
  components?: never;
};

const navigationButton =
  'pointer-events-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-selection hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-disabled:pointer-events-none aria-disabled:opacity-40';
const calendarStyles: Partial<ClassNames> = {
  root: 'baton-scrollbar w-fit max-w-full overflow-x-auto overscroll-x-contain text-body text-foreground tabular-nums max-sm:text-section',
  months: 'relative flex flex-wrap justify-center gap-x-4 gap-y-3',
  month: 'w-fit',
  [UI.MonthCaption]: 'flex h-8 items-center justify-center font-medium',
  nav: 'pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-between',
  [UI.PreviousMonthButton]: navigationButton,
  [UI.NextMonthButton]: navigationButton,
  [UI.MonthGrid]: 'border-separate border-spacing-x-0 border-spacing-y-0.5',
  weekday: 'h-7 text-center text-caption font-medium text-muted-foreground',
  day: 'size-8 p-0 text-center align-middle',
  [UI.DayButton]:
    'grid size-8 place-items-center rounded-md hover:bg-selection focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40',
  today: 'underline underline-offset-2 [&>button]:underline [&>button]:underline-offset-2',
  outside: 'text-muted-foreground',
  hidden: 'invisible',
  selected:
    '[&>button]:bg-selection [&>button]:font-medium [&>button]:text-foreground [&>button]:hover:bg-selection-hover forced-colors:[&>button]:border forced-colors:[&>button]:border-current',
  [SelectionState.range_start]:
    'rounded-s-md bg-selection data-selected:[&>button]:bg-selection-hover data-selected:[&>button:hover]:bg-selection-pressed',
  [SelectionState.range_middle]:
    'bg-selection data-selected:[&>button]:bg-transparent data-selected:[&>button]:font-normal data-selected:[&>button:hover]:bg-selection-hover forced-colors:[&>button]:border-dotted',
  [SelectionState.range_end]:
    'rounded-e-md bg-selection data-selected:[&>button]:bg-selection-hover data-selected:[&>button:hover]:bg-selection-pressed',
};

const compactNavigationButton =
  'z-10 grid size-8 place-items-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-40';
const compactCalendarStyles: Partial<ClassNames> = {
  ...calendarStyles,
  root: 'baton-scrollbar w-fit max-w-full overflow-x-auto overscroll-x-contain text-body text-card-foreground max-sm:text-section',
  months: 'relative flex flex-wrap justify-center gap-4',
  [UI.MonthCaption]: 'flex h-11 items-center justify-center font-medium',
  [UI.Nav]: 'absolute inset-x-0 top-1.5 flex justify-between',
  [UI.PreviousMonthButton]: compactNavigationButton,
  [UI.NextMonthButton]: compactNavigationButton,
  [UI.MonthGrid]: 'border-collapse',
  [UI.Weekday]: 'h-7 text-center text-caption font-medium text-muted-foreground',
  [UI.Day]: 'h-9 w-7 p-0 text-center align-middle',
  [UI.DayButton]:
    'mx-auto grid size-7 place-items-center rounded-lg hover:bg-muted focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40',
  today: '[&>button]:bg-muted [&>button]:font-semibold',
  selected:
    '[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground [&>button]:hover:bg-primary-hover forced-colors:[&>button]:border forced-colors:[&>button]:border-current',
  [SelectionState.range_start]: 'bg-selection rounded-s-md',
  [SelectionState.range_middle]:
    'bg-selection [&>button]:rounded-none forced-colors:[&>button]:border-dotted',
  [SelectionState.range_end]: 'bg-selection rounded-e-md',
};

const chevrons = { left: ChevronLeft, right: ChevronRight, up: ChevronUp, down: ChevronDown };
const calendarComponents: DayPickerProps['components'] = {
  Chevron: function CalendarChevron({ orientation = 'left' }) {
    const Icon = chevrons[orientation];
    return <Icon size={16} aria-hidden="true" />;
  },
};

export const Calendar = memo(function Calendar({
  locale,
  labels,
  density = 'default',
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  const activeLocale = useLocale();
  const resolvedLocale = locale ?? (activeLocale === 'en-US' ? enUS : zhCN);
  const resolvedLabels = useMemo(
    () => (resolvedLocale.code === 'en-US' ? { ...englishCalendarLabels, ...labels } : labels),
    [labels, resolvedLocale],
  );
  return (
    <DayPicker
      {...props}
      locale={resolvedLocale}
      labels={resolvedLabels}
      showOutsideDays={showOutsideDays}
      classNames={density === 'compact' ? compactCalendarStyles : calendarStyles}
      components={calendarComponents}
    />
  );
});
