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

  return (
    <CatalogPanel title="日历选择">
      <div className="catalog-panel-body grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-5">
        <section aria-label="仅浏览">
          <h3 className="mb-2 text-label font-semibold">仅浏览</h3>
          <Calendar {...calendarDates} />
        </section>
        <section aria-label="单日选择">
          <h3 className="mb-2 text-label font-semibold">单日选择</h3>
          <Calendar
            {...calendarDates}
            mode="single"
            required
            selected={single}
            onSelect={setSingle}
          />
        </section>
        <section aria-label="多日选择">
          <h3 className="mb-2 text-label font-semibold">多日选择</h3>
          <Calendar {...calendarDates} mode="multiple" selected={multiple} onSelect={setMultiple} />
        </section>
        <section aria-label="选择日期范围">
          <h3 className="mb-2 text-label font-semibold">选择日期范围</h3>
          <Calendar
            {...calendarDates}
            mode="range"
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
