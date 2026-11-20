import {
  Calendar,
  DatePicker,
  type DateRange,
  DateRangePicker,
  type DateRangePreset,
  Field,
  TimePicker,
} from '@batonai/ui/components';
import { formatDateRange } from '@batonai/ui/format';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench } from './component-workbench';
import { DateAndTimeCalendars } from './date-and-time-calendars';
import { DateAndTimeMatrix } from './date-and-time-matrix';

const meta = {
  title: 'Components/Date and Time',
  tags: ['catalog'],
  // Picker labels omit the displayed value, and the calendar matrix repeats navigation landmarks.
  parameters: { a11y: { test: 'todo' } },
} satisfies Meta;
export default meta;

const referenceDate = new Date(2026, 10, 19);
const defaultDate = new Date(2026, 10, 24);
const defaultTime = '09:30';
const defaultReportRange: DateRange = { from: new Date(2026, 10, 18), to: new Date(2026, 10, 20) };
const rangePresets: readonly DateRangePreset[] = [
  { label: '最近 7 天', range: { from: new Date(2026, 10, 13), to: new Date(2026, 10, 19) } },
  { label: '本月', range: { from: new Date(2026, 10, 1), to: new Date(2026, 10, 30) } },
  { label: '跨年区间', range: { from: new Date(2025, 11, 28), to: new Date(2026, 0, 3) } },
];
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
          <legend className="mb-2 text-label font-medium">每日运行时段</legend>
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
        <h3 className="mb-2 text-label font-medium">跨月报表日期范围</h3>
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
  const [range, setRange] = useState<DateRange | undefined>(defaultReportRange);
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setDate(defaultDate);
    setTime(defaultTime);
    setRange(defaultReportRange);
    setRevision((previous) => previous + 1);
  };

  return (
    <ComponentWorkbench
      title="日期与时间"
      status={`${date ? formatDate.format(date) : '未选日期'} · ${time || '未选时间'} · ${range?.from ? formatDateRange(range, { now: referenceDate }) : '未选范围'}`}
      onReset={reset}
      preview={
        <div key={revision} className="grid gap-4">
          <div className="flex flex-wrap gap-4">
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
            <Field label="日期范围" optional>
              {(control) => (
                <DateRangePicker
                  {...control}
                  label="选择日期范围"
                  value={range}
                  onValueChange={setRange}
                  presets={rangePresets}
                  defaultMonth={referenceDate}
                  now={referenceDate}
                  clearable
                />
              )}
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-caption text-muted-foreground">工具栏筛选形态：</span>
            <DateRangePicker
              variant="filter"
              label="运行日期"
              value={range}
              onValueChange={setRange}
              presets={rangePresets}
              defaultMonth={referenceDate}
              now={referenceDate}
            />
          </div>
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

export const Workbench: StoryObj = { render: () => <DateAndTimeWorkbench /> };
