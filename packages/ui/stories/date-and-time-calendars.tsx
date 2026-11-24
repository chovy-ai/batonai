import { Calendar } from '@batonai/ui/components';
import { useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { CatalogPanel } from './catalog-layout';

export function DateAndTimeCalendars({
  referenceDate,
  defaultDate,
}: {
  referenceDate: Date;
  defaultDate: Date;
}) {
  const [single, setSingle] = useState(defaultDate);
  const [multiple, setMultiple] = useState<Date[] | undefined>([referenceDate, defaultDate]);
  const [range, setRange] = useState<DateRange | undefined>({ from: referenceDate });
  const calendarDates = { today: referenceDate, defaultMonth: referenceDate };
  const headingStyle = 'mb-2 text-label font-medium text-muted-foreground';

  return (
    <CatalogPanel title="日历选择">
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border @min-[36rem]:grid-cols-2 @min-[66rem]:grid-cols-4 [&>section]:min-w-0 [&>section]:bg-card [&>section]:p-3">
        <section aria-label="仅浏览">
          <h3 className={headingStyle}>仅浏览</h3>
          <Calendar {...calendarDates} labels={{ labelNav: () => '仅浏览日历导航' }} />
        </section>
        <section aria-label="单日选择">
          <h3 className={headingStyle}>单日选择</h3>
          <Calendar
            {...calendarDates}
            mode="single"
            labels={{ labelNav: () => '单日选择日历导航' }}
            required
            selected={single}
            onSelect={setSingle}
          />
        </section>
        <section aria-label="多日选择">
          <h3 className={headingStyle}>多日选择</h3>
          <Calendar
            {...calendarDates}
            mode="multiple"
            labels={{ labelNav: () => '多日选择日历导航' }}
            selected={multiple}
            onSelect={setMultiple}
          />
        </section>
        <section aria-label="选择日期范围">
          <h3 className={headingStyle}>选择日期范围</h3>
          <Calendar
            {...calendarDates}
            mode="range"
            labels={{ labelNav: () => '日期范围选择日历导航' }}
            min={1}
            selected={range}
            onSelect={setRange}
            showOutsideDays={false}
          />
        </section>
      </div>
    </CatalogPanel>
  );
}
