import { Calendar, DatePicker, Field, TimePicker } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { ComponentWorkbench } from './component-workbench';
import { DateAndTimeCalendars } from './date-and-time-calendars';
import { DateAndTimeMatrix } from './date-and-time-matrix';

const meta = { title: 'Components/Date and Time', tags: ['catalog'] } satisfies Meta;
export default meta;

const referenceDate = new Date(2026, 10, 19);
const defaultDate = new Date(2026, 10, 24);
const defaultTime = '09:30';
const defaultReportRange = { from: new Date(2026, 10, 28), to: new Date(2026, 11, 2) };
const unavailable = [
  { before: referenceDate, after: new Date(2026, 10, 30) },
  { dayOfWeek: [0, 6] },
];
const formatDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' });

function DateAndTimeScenarios() {
  const [bookingDate, setBookingDate] = useState<Date | undefined>(defaultDate);
  const [startTime, setStartTime] = useState<string | undefined>('00:00');
  const [endTime, setEndTime] = useState<string | undefined>('23:59');
  const [reportRange, setReportRange] = useState<DateRange | undefined>(defaultReportRange);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-x-8 gap-y-5">
        <Field label="预约日期" description="可预约 11 月 19 日至 30 日的工作日。">
          {(control) => (
            <DatePicker
              {...control}
              label="选择预约日期"
              value={bookingDate}
              onValueChange={setBookingDate}
              defaultMonth={referenceDate}
              disabledDates={unavailable}
            />
          )}
        </Field>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-label font-semibold">每日运行时段</legend>
          <div className="flex flex-wrap gap-4">
            <Field label="开始时间">
              {(control) => (
                <TimePicker
                  {...control}
                  label="选择开始时间"
                  value={startTime}
                  onValueChange={setStartTime}
                />
              )}
            </Field>
            <Field label="结束时间">
              {(control) => (
                <TimePicker
                  {...control}
                  label="选择结束时间"
                  value={endTime}
                  onValueChange={setEndTime}
                />
              )}
            </Field>
          </div>
        </fieldset>
      </div>
      <section aria-label="跨月报表日期范围">
        <h3 className="mb-2 text-label font-semibold">跨月报表日期范围</h3>
        <Calendar
          mode="range"
          defaultMonth={referenceDate}
          today={referenceDate}
          numberOfMonths={2}
          selected={reportRange}
          onSelect={setReportRange}
          showOutsideDays={false}
        />
      </section>
    </div>
  );
}

function DateAndTimeWorkbench() {
  const [date, setDate] = useState<Date | undefined>(defaultDate);
  const [time, setTime] = useState<string | undefined>(defaultTime);
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setDate(defaultDate);
    setTime(defaultTime);
    setRevision((previous) => previous + 1);
  };

  return (
    <ComponentWorkbench
      title="日期与时间"
      status={`${date ? formatDate.format(date) : '未选日期'} · ${time || '未选时间'}`}
      onReset={reset}
      preview={
        <div key={revision} className="flex flex-wrap gap-4">
          <Field label="日期" optional>
            {(control) => (
              <DatePicker
                {...control}
                label="选择日期"
                value={date}
                onValueChange={setDate}
                defaultMonth={referenceDate}
                clearable
              />
            )}
          </Field>
          <Field label="时间" optional>
            {(control) => (
              <TimePicker
                {...control}
                label="选择时间"
                value={time}
                onValueChange={setTime}
                clearable
              />
            )}
          </Field>
        </div>
      }
      matrix={
        <DateAndTimeMatrix
          key={revision}
          defaultMonth={referenceDate}
          defaultDate={defaultDate}
          defaultTime={defaultTime}
        />
      }
      scenario={<DateAndTimeScenarios key={revision} />}
    >
      <DateAndTimeCalendars
        key={revision}
        referenceDate={referenceDate}
        defaultDate={defaultDate}
      />
    </ComponentWorkbench>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <DateAndTimeWorkbench /> };
