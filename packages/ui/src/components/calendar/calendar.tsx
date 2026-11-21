import { memo } from 'react';
import {
  type ClassNames,
  DayPicker,
  type DayPickerProps,
  SelectionState,
  UI,
} from 'react-day-picker';
import { zhCN } from 'react-day-picker/locale';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '../../icons';

type CalendarProps = DayPickerProps & {
  density?: 'default' | 'compact';
  className?: never;
  classNames?: never;
  style?: never;
  styles?: never;
  components?: never;
};

const navigationButton =
  'z-10 grid size-8 place-items-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-40';
const calendarStyles: Partial<ClassNames> = {
  root: 'baton-scrollbar w-fit max-w-full overflow-x-auto overscroll-x-contain text-label text-card-foreground',
  months: 'relative flex flex-wrap justify-center gap-4',
  month: 'w-fit',
  [UI.MonthCaption]: 'flex h-8 items-center justify-center font-medium',
  nav: 'absolute inset-x-0 top-0 flex justify-between',
  [UI.PreviousMonthButton]: navigationButton,
  [UI.NextMonthButton]: navigationButton,
  [UI.MonthGrid]: 'border-collapse',
  weekday: 'h-8 text-center text-caption font-normal text-muted-foreground',
  day: 'size-8 p-0 text-center align-middle',
  [UI.DayButton]:
    'grid size-8 place-items-center rounded-md hover:bg-muted focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40',
  today: '[&>button]:font-semibold [&>button]:underline [&>button]:underline-offset-2',
  outside: 'text-muted-foreground',
  hidden: 'invisible',
  selected:
    '[&>button]:bg-selection [&>button]:font-semibold [&>button]:text-card-foreground [&>button]:hover:bg-selection-hover',
  [SelectionState.range_start]: 'bg-selection rounded-s-md',
  [SelectionState.range_middle]: 'bg-selection [&>button]:rounded-none',
  [SelectionState.range_end]: 'bg-selection rounded-e-md',
};

const compactCalendarStyles: Partial<ClassNames> = {
  ...calendarStyles,
  [UI.MonthCaption]: 'flex h-11 items-center justify-center font-medium',
  [UI.Nav]: 'absolute inset-x-0 top-1.5 flex justify-between',
  [UI.Weekday]: 'h-7 text-center text-caption font-normal text-muted-foreground',
  [UI.Day]: 'h-9 w-7 p-0 text-center align-middle',
  [UI.DayButton]:
    'mx-auto grid size-7 place-items-center rounded-lg hover:bg-muted focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40',
  today: '[&>button]:bg-muted [&>button]:font-semibold',
  selected:
    '[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground [&>button]:hover:bg-primary-hover',
};

const chevrons = { left: ChevronLeft, right: ChevronRight, up: ChevronUp, down: ChevronDown };
const calendarComponents: DayPickerProps['components'] = {
  Chevron: function CalendarChevron({ orientation = 'left' }) {
    const Icon = chevrons[orientation];
    return <Icon size={16} aria-hidden="true" />;
  },
};

export const Calendar = memo(function Calendar({
  locale = zhCN,
  density = 'default',
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      {...props}
      locale={locale}
      showOutsideDays={showOutsideDays}
      classNames={density === 'compact' ? compactCalendarStyles : calendarStyles}
      components={calendarComponents}
    />
  );
});
