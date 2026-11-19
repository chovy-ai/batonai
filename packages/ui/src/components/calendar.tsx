import { memo } from 'react';
import {
  type ClassNames,
  DayPicker,
  type DayPickerProps,
  SelectionState,
  UI,
} from 'react-day-picker';
import { zhCN } from 'react-day-picker/locale';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '../icons';

type CalendarProps = DayPickerProps & {
  className?: never;
  classNames?: never;
  style?: never;
  styles?: never;
  components?: never;
};

const navigationButton =
  'z-10 grid size-8 place-items-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-disabled:opacity-40';
const calendarStyles: Partial<ClassNames> = {
  root: 'w-fit max-w-full overflow-x-auto text-label text-card-foreground',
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
  selected: '[&>button]:bg-brand-muted [&>button]:font-semibold [&>button]:text-brand-ink',
  [SelectionState.range_start]: 'bg-brand-muted rounded-s-md',
  [SelectionState.range_middle]: 'bg-brand-muted [&>button]:rounded-none',
  [SelectionState.range_end]: 'bg-brand-muted rounded-e-md',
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
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      {...props}
      locale={locale}
      showOutsideDays={showOutsideDays}
      classNames={calendarStyles}
      components={calendarComponents}
    />
  );
});
